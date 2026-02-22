// ============================================
// CONFIGURATION & STATE
// ============================================

// Configuration
const CONFIG = {
    maxRetries: 3,
    timeout: 30000,
    chunkSize: 1024 * 1024, // 1MB chunks used for manual downloads
    storageKey: 'instaSave_downloads'
};

// State Management
let currentVideo = {
    url: null,
    streamUrl: null,
    blob: null,
    title: null,
    duration: 0,
    quality: 'hd'
};

let downloadQueue = [];
let isProcessing = false;
let retryCount = 0;

// ============================================
// ALGORITHM 1: URL VALIDATION & EXTRACTION
// ============================================

/**
 * Validates and extracts Instagram video ID from URL
 * Supports: posts, reels, IGTV, stories
 */
function extractVideoId(inputUrl) {
    console.log('🔍 Validating URL:', inputUrl);

    if (!inputUrl || typeof inputUrl !== 'string') {
        throw new Error('❌ Invalid Instagram URL - empty or not a string');
    }

    let url = inputUrl.trim();
    if (!url) {
        throw new Error('❌ Invalid Instagram URL - empty after trim');
    }

    // Remove query parameters and fragments first
    url = url.split(/[?#]/)[0];

    // Try to parse using the URL API to reliably extract the pathname
    try {
        // Ensure scheme exists for URL parser
        const u = new URL(url.startsWith('http') ? url : 'https://' + url);
        url = u.pathname; // e.g. /p/ID/
        console.log('📍 Extracted pathname:', url);
    } catch (e) {
        console.log('URL parsing failed, using fallback:', e.message);
        // Fallback: extract just the path part
        const idx = url.indexOf('instagram.com');
        if (idx !== -1) {
            url = url.substring(idx + 'instagram.com'.length);
        }
        console.log('📍 Fallback pathname:', url);
    }

    // Normalize: remove trailing slash, keep leading slash
    url = url.replace(/\/$/, ''); // Remove trailing slash
    if (!url.startsWith('/')) {
        url = '/' + url; // Ensure starts with /
    }
    console.log('📍 Normalized URL:', url);

    // URL validation patterns (apply to pathname)
    const patterns = {
        post: /\/p\/([A-Za-z0-9_-]+)/,
        reel: /\/reel\/([A-Za-z0-9_-]+)/,
        tv: /\/tv\/([A-Za-z0-9_-]+)/,
        story: /\/stories\/([^\/]+)\/([0-9]+)/
    };

    for (const [type, pattern] of Object.entries(patterns)) {
        const match = url.match(pattern);
        if (match) {
            const id = match[1] || match[2];
            console.log(`✅ Found ${type} video ID:`, id);
            return {
                type: type,
                id: id,
                fullId: match[0]
            };
        }
    }

    console.error('❌ No patterns matched');
    console.error('  Normalized URL:', url);
    console.error('  Raw input:', inputUrl);
    throw new Error('❌ Invalid Instagram URL - must be a direct link to a post, reel, IGTV, or story');
}

// (client-side proxy logic removed; server handles network requests)

// (video extraction function removed — handled by backend)

// the following helper functions used to assist extraction; no longer required

// previous helpers for parsing that are no longer invoked; left here in case we revert to client-side extraction

// ============================================
// ALGORITHM 4: CHUNKED VIDEO DOWNLOAD
// ============================================

/**
 * Downloads video in chunks with progress tracking
 * Implements resumable downloads for large files
 */
// chunked download remains for manual blob retrieval when the user asks to save locally.
// we will still call this on the backend stream endpoint so CORS is satisfied.

/**
 * Direct download fallback
 */
async function directDownload(videoUrl, onProgress) {
    const response = await fetch(videoUrl);
    const reader = response.body.getReader();
    const contentLength = parseInt(response.headers.get('content-length') || '0');

    let receivedLength = 0;
    const chunks = [];

    while (true) {
        const { done, value } = await reader.read();

        if (done) break;

        chunks.push(value);
        receivedLength += value.length;

        if (contentLength) {
            const progress = (receivedLength / contentLength) * 100;
            onProgress(progress);
        }
    }

    const blob = new Blob(chunks, { type: 'video/mp4' });
    return blob;
}

/**
 * Download video in chunks with progress tracking
 */
const downloadVideoInChunks = directDownload;

// ============================================
// ============================================
// PROXY FETCH FUNCTION
// ============================================

/**
 * Fetches Instagram page through backend proxy to avoid CORS issues
 */
async function fetchWithProxy(instagramUrl) {
    try {
        const response = await fetch('/api/download', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ url: instagramUrl })
        });

        if (!response.ok) {
            throw new Error(`Proxy fetch failed with status ${response.status}`);
        }

        const data = await response.json();
        
        if (data.error) {
            throw new Error(data.error);
        }

        return data;
    } catch (error) {
        console.error('❌ Proxy fetch error:', error);
        throw new Error(`Failed to fetch video data via proxy: ${error.message}`);
    }
}

// ============================================
// ALGORITHM 5: VIDEO PROCESSING PIPELINE
// ============================================

/**
 * Main video processing pipeline
 * Coordinates all extraction and download steps
 */
async function processVideo(url) {
    console.log('🚀 Starting video processing pipeline...');

    try {
        // Step 1: Validate and extract ID
        showProgress(10, 'Validating URL...');
        const videoInfo = extractVideoId(url);

        // Step 2: Fetch video metadata via proxy
        showProgress(30, 'Fetching video data...');
        const instagramUrl = `https://www.instagram.com/${videoInfo.type}/${videoInfo.id}/`;
        const videoData = await fetchWithProxy(instagramUrl);

        if (!videoData.videoUrl && !videoData.streamUrl) {
            throw new Error('No video URL found in response');
        }

        // Step 3: Download video in chunks
        showProgress(70, 'Downloading video...');
        const videoUrl = videoData.streamUrl || videoData.videoUrl;
        const videoBlob = await downloadVideoInChunks(videoUrl, (progress) => {
            const totalProgress = 70 + (progress * 0.3);
            showProgress(totalProgress, `Downloading... ${Math.round(progress)}%`);
        });

        // Step 4: Process and prepare video
        showProgress(100, 'Processing complete!');

        return {
            blob: videoBlob,
            url: URL.createObjectURL(videoBlob),
            title: videoData.title || 'Instagram Video',
            thumbnail: videoData.thumbnail,
            duration: videoData.duration || 0,
            originalUrl: videoData.videoUrl
        };

    } catch (error) {
        console.error('❌ Pipeline failed:', error);
        throw error;
    }
}

// ============================================
// UI UPDATE FUNCTIONS
// ============================================

function showProgress(percent, message) {
    const progressSection = document.getElementById('progressSection');
    const progressFill = document.getElementById('progressFill');
    const progressText = document.getElementById('progressText');

    progressSection.style.display = 'block';
    progressFill.style.width = `${percent}%`;
    progressText.textContent = message;

    if (percent >= 100) {
        setTimeout(() => {
            progressSection.style.display = 'none';
        }, 1000);
    }
}

function showError(message) {
    const errorSection = document.getElementById('errorSection');
    const errorMessage = document.getElementById('errorMessage');

    errorMessage.textContent = message;
    errorSection.style.display = 'block';
    
    // Hide progress if visible
    document.getElementById('progressSection').style.display = 'none';
}

function hideError() {
    document.getElementById('errorSection').style.display = 'none';
}

// ============================================
// MAIN FUNCTIONS
// ============================================

async function startFetching() {
    const url = document.getElementById('videoUrl').value.trim();
    if (!url) {
        showError('Please enter an Instagram URL');
        return;
    }

    hideError();
    try {
        const videoData = await processVideo(url);
        displayVideo(videoData);
        saveToRecent(videoData);
        currentVideo = videoData;
    } catch (error) {
        showError(error.message || 'Failed to download video');
    }
}

function displayVideo(videoData) {
    const resultSection = document.getElementById('resultSection');
    const videoElement = document.getElementById('downloadedVideo');
    const videoSource = document.getElementById('videoSource');
    const durationSpan = document.getElementById('videoDuration');
    const qualitySpan = document.getElementById('videoQuality');

    videoSource.src = videoData.streamUrl || videoData.videoUrl;
    videoElement.load();

    durationSpan.textContent = formatDuration(videoData.duration);
    qualitySpan.textContent = videoData.quality || 'HD';

    resultSection.style.display = 'block';
}

async function downloadVideo() {
    if (!currentVideo.videoUrl && !currentVideo.streamUrl) {
        showError('No video available to download');
        return;
    }

    try {
        // fetch the server stream as blob for precise download progress
        const url = currentVideo.streamUrl || `/api/stream?url=${encodeURIComponent(currentVideo.videoUrl)}`;
        const blob = await downloadVideoInChunks(url, (progress) => {
            showProgress(70 + progress * 0.3, `Preparing download ${Math.round(progress)}%`);
        });

        const downloadUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = `instagram_video_${Date.now()}.mp4`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);

        setTimeout(() => URL.revokeObjectURL(downloadUrl), 100);
        showNotification('Download started!');
    } catch (error) {
        showError('Failed to download video');
    }
}

function showFloatingPlayer() {
    const player = document.getElementById('floatingPlayer');
    const video = document.getElementById('floatingVideo');
    const source = document.getElementById('floatingSource');

    if (currentVideo.url) {
        source.src = currentVideo.url;
        video.load();
        video.play();

        player.style.display = 'block';
        
        // Setup video listeners
        setupPlayerListeners();
    }
}

function setupPlayerListeners() {
    const video = document.getElementById('floatingVideo');
    const timelineFill = document.getElementById('timelineFill');
    const playIcon = document.getElementById('playIcon');
    const muteIcon = document.getElementById('muteIcon');
    const timeDisplay = document.getElementById('timeDisplay');

    video.addEventListener('timeupdate', () => {
        const progress = (video.currentTime / video.duration) * 100;
        timelineFill.style.width = `${progress}%`;
        
        timeDisplay.textContent = `${formatDuration(video.currentTime)} / ${formatDuration(video.duration)}`;
    });

    playIcon.className = video.paused ? 'fas fa-play' : 'fas fa-pause';
}

function togglePlay() {
    const video = document.getElementById('floatingVideo');
    const icon = document.getElementById('playIcon');

    if (video.paused) {
        video.play();
        icon.className = 'fas fa-pause';
    } else {
        video.pause();
        icon.className = 'fas fa-play';
    }
}

function toggleMute() {
    const video = document.getElementById('floatingVideo');
    const icon = document.getElementById('muteIcon');

    video.muted = !video.muted;
    icon.className = video.muted ? 'fas fa-volume-mute' : 'fas fa-volume-up';
}

function seekVideo(event) {
    const video = document.getElementById('floatingVideo');
    const timeline = event.currentTarget;
    const rect = timeline.getBoundingClientRect();
    const pos = (event.clientX - rect.left) / rect.width;
    
    video.currentTime = pos * video.duration;
}

function minimizePlayer() {
    document.getElementById('floatingPlayer').style.display = 'none';
    document.getElementById('minimizedPlayer').style.display = 'flex';
}

function maximizePlayer() {
    document.getElementById('minimizedPlayer').style.display = 'none';
    document.getElementById('floatingPlayer').style.display = 'block';
}

function closePlayer() {
    const video = document.getElementById('floatingVideo');
    video.pause();
    video.currentTime = 0;
    
    document.getElementById('floatingPlayer').style.display = 'none';
    document.getElementById('minimizedPlayer').style.display = 'none';
}

function copyVideoUrl() {
    const toCopy = currentVideo.streamUrl || currentVideo.videoUrl || '';
    if (toCopy) {
        navigator.clipboard.writeText(toCopy);
        showNotification('Video URL copied to clipboard!');
    }
}

function retryDownload() {
    hideError();
    startFetching();
}

// --------------------------------------------
// Picture in Picture helpers
// --------------------------------------------
async function enterPip() {
    const video = document.getElementById('downloadedVideo');
    if ('pictureInPictureEnabled' in document) {
        try {
            if (document.pictureInPictureElement) {
                await document.exitPictureInPicture();
            } else {
                await video.requestPictureInPicture();
            }
        } catch (err) {
            console.warn('PiP failed', err);
            showNotification('Picture-in-Picture unsupported');
        }
    }
}

function setExample(type) {
    const examples = {
        reel: 'https://www.instagram.com/reel/CxGxLxMoy6V/',
        post: 'https://www.instagram.com/p/CxGxLxMoy6V/',
        igtv: 'https://www.instagram.com/tv/CxGxLxMoy6V/'
    };
    
    document.getElementById('videoUrl').value = examples[type];
}

// ============================================
// UTILITY FUNCTIONS
// ============================================

function formatDuration(seconds) {
    if (!seconds || isNaN(seconds)) return '0:00';
    
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function showNotification(message) {
    const notification = document.createElement('div');
    notification.className = 'notification';
    notification.textContent = message;
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #4CAF50;
        color: white;
        padding: 15px 25px;
        border-radius: 5px;
        box-shadow: 0 3px 10px rgba(0,0,0,0.2);
        z-index: 2000;
        animation: slideInRight 0.3s;
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.remove();
    }, 3000);
}

function saveToRecent(videoData) {
    let recent = JSON.parse(localStorage.getItem(CONFIG.storageKey) || '[]');
    
    recent.unshift({
        url: videoData.url,
        thumbnail: videoData.thumbnail || `https://picsum.photos/200/300?random=${Date.now()}`,
        title: videoData.title,
        duration: videoData.duration,
        timestamp: Date.now()
    });
    
    if (recent.length > 12) {
        recent = recent.slice(0, 12);
    }
    
    localStorage.setItem(CONFIG.storageKey, JSON.stringify(recent));
    displayRecent();
}

function displayRecent() {
    const recent = JSON.parse(localStorage.getItem(CONFIG.storageKey) || '[]');
    const recentList = document.getElementById('recentList');
    
    if (recent.length === 0) {
        recentList.innerHTML = '<p class="no-recent">No recent downloads</p>';
        return;
    }
    
    recentList.innerHTML = recent.map(item => `
        <div class="recent-item" onclick="loadRecent('${item.url}')">
            <img src="${item.thumbnail}" alt="${item.title}">
            <div class="recent-item-info">
                <strong>${item.title.substring(0, 20)}...</strong>
                <br>
                <small>${formatDuration(item.duration)}</small>
            </div>
        </div>
    `).join('');
}

function loadRecent(url) {
    // This would need to re-fetch the video
    // For now, just set the URL
    document.getElementById('videoUrl').value = url;
    startFetching();
}

// Initialize on load
document.addEventListener('DOMContentLoaded', () => {
    displayRecent();
});

// Add CSS for notifications
const style = document.createElement('style');
style.textContent = `
    @keyframes slideInRight {
        from {
            transform: translateX(100%);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    
    .notification {
        transition: all 0.3s;
    }
`;
document.head.appendChild(style);