# Kino

**Local Video Player with YouTube-Style Up Next & Curated Suggestions (Windows Desktop · Tauri v2)**

Built for watching downloaded batch anime, series, and local video folders. Kino pairs a lightweight **Rust (Tauri v2)** streaming backend with a clean dark cinema **React + TypeScript** interface featuring configurable skip controls (`-10s`, `-5s`, `+10s`, `+85s Skip OP`), visual video thumbnails with watch progress bars, a fullscreen drag-up suggestion drawer, and full user control over which folders feed into Suggestions.

## Architecture

- **Zero-Dependency Core Engine (`lib/`):** Natural episode parser, User-Curated Suggestion & Up Next queue engine, playback progress & skip presets, and `.srt → .vtt` subtitle converter (unit-tested in Node 22).
- **Lightweight Rust Backend (`src-tauri/`):** Recursive local folder & subtitle scanner, multi-threaded `127.0.0.1` HTTP Range (`206 Partial Content`) video streaming server, and local JSON persistence.
- **Desktop Frontend (`src/`):** React 19 + TypeScript + Tailwind CSS v4 (Dark Cinema Studio UI, `EN / ID`).

## Local Development

```bash
npm install
npm test
npm run typecheck
npm run tauri:dev
```

## License

MIT © 2026 Taqiyuddin Dzaky
