# VERTEX — Open World Adventure

A browser-based 3D exploration and parkour game built with Three.js.

## Run locally
1. Download or clone this folder.
2. Open `index.html` in a modern browser. If your browser blocks ES modules from `file://`, run a local static server:
   - Python: `python -m http.server 8000`
   - Then visit `http://localhost:8000`.
3. Internet access is required to load Three.js from jsDelivr and the optional Google font.

## Controls
- **WASD** — Move
- **Mouse** — Look around
- **Shift** — Sprint
- **Space** — Jump (buffered jump + coyote time)
- **Ctrl** — Slide
- **E** — Interact / start the rooftop time trial
- **V** — Toggle first-person / third-person camera
- **Esc** — Pause

## GitHub Pages
Upload `index.html`, `style.css`, `app.js`, and `README.md` to the repository root. Enable GitHub Pages in repository Settings → Pages.

## Notes
- No API keys, backend, or build step required.
- Best rooftop time is saved locally in the browser using `localStorage`.
- The world is procedurally assembled from Three.js geometry. This is a playable prototype foundation; it uses simplified arcade collision rather than a full rigid-body physics engine.
