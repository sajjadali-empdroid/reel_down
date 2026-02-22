# Instagram Video Downloader

Simple website that allows users to download Instagram videos and float a player on the screen. The frontend is plain HTML/CSS/JavaScript; the backend is an Express proxy that extracts and streams Instagram video content.

## Features

- Paste Instagram post/reel/igtv URL and fetch video
- In-page floating player / minimized player
- Picture-in-Picture support
- Recent downloads stored in `localStorage`
- Server-side extraction with caching and ranged streaming

## Running locally

```powershell
# install dependencies
npm install

# start server (port 3000 by default)
npm start
# or use nodemon during development:
npm run dev
```

Open `index.html` in your browser (e.g., via a local static server or `live-server` extension). The frontend code will call the backend at `http://localhost:3000`.

## API

- `POST /api/download` – body `{ url: string }`, returns JSON `{ success, videoUrl, streamUrl, title?, thumbnail?, duration? }`.
- `GET /api/stream?url=...` – streams remote video with support for `Range` headers. Only `cdninstagram.com` or `instagram.com` hosts are allowed.

## Notes & considerations

- Instagram may change their HTML or block scrapers; adjust extraction as needed.
- Always respect Instagram's Terms of Service and copyright laws.
- For production, deploy the backend behind HTTPS, add rate limiting, authentication, and legal disclaimers.

## Next improvements

- Add server-side caching (Redis or disk) across restarts
- Support download progress on frontend using the stream endpoint
- Improve URL validation and error messages
- Implement dark/light theme toggle

Enjoy!