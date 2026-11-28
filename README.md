# Jungle Rush

A real, playable 3D endless runner built with Three.js / WebGL2 — no game engine, no build step, no paid assets. Everything (environment, character, obstacles, coins, audio) is generated procedurally in code.

## Running it locally

Because the game uses native ES modules (`<script type="module">`), you can't just double-click `index.html` — browsers block module imports over the `file://` protocol. Serve the folder instead:

```bash
# from inside the folder that contains index.html
python3 -m http.server 8000
# then open http://localhost:8000 in your browser
```

Any static server works (`npx serve`, VS Code's "Live Server" extension, etc.) — the game has no server-side code and no dependencies to install.

Three.js itself is loaded at runtime from a CDN (jsDelivr) via an import map in `index.html`, so you need an internet connection the first time each browser loads it (it's cached after that). If you'd rather have it fully offline, download `three.module.js` (v0.160.0) from https://unpkg.com/three@0.160.0/build/three.module.js and point the import map in `index.html` at a local copy instead.

## Publishing to GitHub Pages

This zip is already flat — `index.html` sits at the top level, right next to `style.css`, `README.md` and the `js/` folder — so you can unzip it straight into a new repository with no restructuring. Every asset reference in the code is a **relative path** (`style.css`, `js/main.js`, etc. — never a leading `/`), so it works identically whether the site ends up at the root of a custom domain or nested under `https://<username>.github.io/<repo>/`.

### Option A — upload through the GitHub website (no git needed)

1. On GitHub, click **New repository**, give it a name (e.g. `jungle-rush`), and create it (public, no README/`.gitignore`/license — leave it empty).
2. Unzip `jungle-rush.zip` on your computer. You should see `index.html`, `style.css`, `README.md` and a `js/` folder sitting directly inside the extracted folder.
3. On the new repo's page, click **Add file → Upload files**.
4. Drag in `index.html`, `style.css`, `README.md`, and the whole `js` folder (GitHub preserves the folder structure automatically). Commit the upload.
5. Go to **Settings → Pages**.
6. Under "Build and deployment" → **Source**, choose **Deploy from a branch**. Under "Branch", pick `main` and the folder **`/ (root)`**. Click **Save**.
7. Wait 1–2 minutes, then refresh the Pages settings page — it will show your live URL: `https://<username>.github.io/<repo>/`.

### Option B — push with git

```bash
# from inside the unzipped jungle-rush folder (the one containing index.html)
git init
git add .
git commit -m "Jungle Rush: initial playable version"
git branch -M main
git remote add origin https://github.com/<username>/<repo>.git
git push -u origin main
```
Then do steps 5–7 above (Settings → Pages → Deploy from branch `main`, folder `/ (root)`).

### Checklist if the page loads blank or 404s on an asset

- The repo must contain `index.html` at the path you told Pages to serve from (root, in both options above) — not nested one level deeper inside an extra `jungle-rush/` folder. If GitHub shows `jungle-rush/index.html` instead of `index.html` at the repo's top level, move the files up one level and re-commit.
- Give GitHub Pages a minute or two after the first deploy, and hard-refresh (Ctrl/Cmd+Shift+R) — it's a static CDN and can cache briefly.
- Open the browser console on the live URL: a red CSP/network error naming `cdn.jsdelivr.net` almost always means a corporate/network firewall is blocking it, not a bug in the repo — try a different network.

No build step, bundler, or `npm install` is ever needed — the committed files *are* the deployed site.

## Controls

**Desktop:** ← / → or A / D to change lanes · ↑ / W / Space to jump · ↓ / S to slide · Esc to pause
**Mobile:** swipe left/right to change lanes, swipe up to jump, swipe down to slide

## Project structure

```
index.html        – page shell, UI markup, import map
style.css         – all UI styling (menu, HUD, pause, game over)
js/config.js      – shared tunable constants (speeds, lane positions, timings)
js/world.js       – procedural jungle: ground/path texture, trees, rocks, ferns, lighting, fog, segment recycling
js/player.js      – procedural explorer character, lane movement, jump/slide, run animation, collision box
js/obstacles.js   – 5 obstacle types (log, rock, wooden barrier, mud pit, hanging branch), spawning & pooling
js/coins.js       – rotating coin spawning, arcs/trails, collection, pooling
js/ui.js          – DOM wiring for menu / HUD / pause / game-over / settings screens
js/audio.js       – fully procedural WebAudio sound effects, ambient jungle bed and generative music (no audio files)
js/main.js        – game loop, state machine, input handling, camera rig, scoring, save system
```

## Implemented features

- Third-person chase camera that follows lane changes and jump height
- Procedural tropical environment: dirt path with hand-painted-style texture, grass, layered low-poly trees with hanging vines, boulder clusters, ferns, atmospheric fog, warm directional "sunlight" with shadows
- Procedural explorer character (hat, backpack, limbs) with running, jumping, sliding and a stumble/fall-over animation on death
- Three-lane movement with smooth tweened lane switching, swipe or keyboard controls
- 5 distinct obstacle types with real AABB collision (log/barrier/mud require a jump, hanging branch requires a slide, boulder cluster requires a lane change) — obstacle layout always guarantees at least one open lane
- Rotating gold coins, including reward trails placed in the lane left open next to an obstacle, plus arched coin patterns
- Endless procedurally generated world via object pooling/recycling (ground, obstacles, coins) — no unbounded memory growth
- Gradually increasing speed over the run
- Full UI flow: main menu, settings (music/SFX toggle + volume), gameplay HUD, pause menu, game-over screen with new-best indicator
- Procedural WebAudio sound effects (jump, slide, coin, collision, footsteps) and a generative ambient/music bed — mute and volume controls, no external audio files
- localStorage save for best score and total coins, persisted across sessions
- Responsive layout for both desktop and mobile touch

## Known limitations

- The player character and jungle decoration are procedurally built from primitive geometry (capsules, spheres, icosahedrons) rather than a sculpted/animated GLB model — this keeps the game 100% dependency-free and license-clean, but it's intentionally stylized/low-poly rather than photorealistic. Swapping in a licensed GLB character or tree/rock asset pack is straightforward: load it in `player.js` / `world.js` with `GLTFLoader` and reuse the existing lane/animation logic.
- Three.js loads from a CDN at runtime (see "Running it locally" above for an offline alternative).
- Audio is generated with the WebAudio API rather than produced from recorded samples — it keeps the project asset-free, but it's synthesized "jungle" ambience rather than real field recordings.
- Performance has been designed around object pooling, capped shadow resolution and a limited fog draw distance, but it has not been profiled on real low-end Android hardware — on very old devices you may want to lower `VISIBLE_SEGMENTS` in `js/config.js` or disable `renderer.shadowMap.enabled` in `js/main.js`.
- This was built and logic-tested (game loop, collisions, scoring, pause/restart, save system) in a sandboxed environment without outbound access to the Three.js CDN, so it could not be visually verified in a real browser before delivery. The code has been reviewed carefully and run through an automated logic smoke test, but please flag anything that looks visually off and it can be fixed quickly.
