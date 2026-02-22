const express = require('express');
const axios = require('axios');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const app = express();
const PORT = process.env.PORT || 3000;

// Rate limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100 // limit each IP to 100 requests per windowMs
});

app.use(cors());
app.use(limiter);
app.use(express.json());

// Instagram video download endpoint
// simple in-memory cache to prevent repeated Instagram fetches
const videoCache = new Map();

app.post('/api/download', async (req, res) => {
    try {
        const { url } = req.body;
        if (!url || !url.includes('instagram.com')) {
            return res.status(400).json({ error: 'Invalid Instagram URL' });
        }

        // check cache
        if (videoCache.has(url)) {
            return res.json(videoCache.get(url));
        }

        const response = await axios.get(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            }
        });

        const html = response.data;

        // attempt to parse __NEXT_DATA__ or sharedData JSON if present
        let videoUrl = null;
        let thumbnail = null;
        let duration = 0;
        let title = extractTitle(html);

        // search for JSON blob
        const jsonMatch = html.match(/<script type="text\/javascript">window\.__NEXT_DATA__ = (\{[\s\S]*?\})<\/script>/);
        if (jsonMatch) {
            try {
                const jsonData = JSON.parse(jsonMatch[1]);
                // traverse to find video_url
                const media = jsonData.props?.pageProps?.media || jsonData.props?.pageProps?.graphql?.shortcode_media;
                if (media) {
                    videoUrl = media.video_url || media.videoUrl || media.playable_url;
                    thumbnail = media.display_url || media.thumbnail_src;
                    duration = media.video_duration || media.duration || 0;
                }
            } catch {};
        }

        // fallback regex patterns
        if (!videoUrl) {
            const videoUrlMatch = html.match(/"video_url":"([^"]+)"/) ||
                                 html.match(/"contentUrl":"([^"]+)"/) ||
                                 html.match(/"playable_url":"([^"]+)"/);
            if (videoUrlMatch) {
                videoUrl = videoUrlMatch[1].replace(/\\u0026/g, '&');
            }
        }

        if (!videoUrl) {
            return res.status(404).json({ error: 'No video found' });
        }

        // build stream url to proxy
        const streamUrl = `/api/stream?url=${encodeURIComponent(videoUrl)}`;

        const result = {
            success: true,
            videoUrl,
            streamUrl,
            thumbnail,
            duration,
            title
        };

        videoCache.set(url, result);
        res.json(result);

    } catch (error) {
        console.error('Proxy error:', error.message || error);
        res.status(500).json({ error: 'Failed to fetch video' });
    }
});

// Extract title helper
function extractTitle(html) {
    const match = html.match(/<title>([^<]+)<\/title>/);
    return match ? match[1].replace('Instagram', '').trim() : 'Instagram Video';
}

// streaming endpoint - proxies video data and honors Range header
app.get('/api/stream', async (req, res) => {
    const { url } = req.query;
    if (!url) return res.status(400).json({ error: 'Missing url' });

    try {
        const parsed = new URL(url);
        // basic whitelist: allow Instagram CDN and related hosts only
        if (!parsed.hostname.endsWith('cdninstagram.com') && !parsed.hostname.endsWith('instagram.com')) {
            return res.status(400).json({ error: 'Not an allowed host' });
        }

        const headers = {};
        if (req.headers.range) {
            headers.Range = req.headers.range;
        }

        const videoResp = await axios.get(url, {
            headers,
            responseType: 'stream',
            timeout: 30000
        });

        // forward relevant headers
        res.set({
            'Content-Type': videoResp.headers['content-type'] || 'video/mp4',
            'Content-Length': videoResp.headers['content-length'],
            'Accept-Ranges': videoResp.headers['accept-ranges'] || 'bytes',
        });
        if (videoResp.headers['content-range']) {
            res.set('Content-Range', videoResp.headers['content-range']);
            res.status(206);
        }

        videoResp.data.pipe(res);
    } catch (err) {
        console.error('Stream error', err.message);
        if (err.response && err.response.status) {
            res.status(err.response.status).end();
        } else {
            res.status(500).json({ error: 'Stream failed' });
        }
    }
});

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
    console.log(`🚀 Proxy server running on http://localhost:${PORT}`);
});