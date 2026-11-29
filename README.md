# Jungle Rush

A real, playable 3D endless runner built with Three.js / WebGL2 — no game engine, no build step, no paid assets. Everything (environment, character, obstacles, coins, audio, and every surface texture) is generated procedurally in code; nothing is downloaded from anywhere else.

**Every file lives at the top level — there are no subfolders at all.** This is deliberate: it means there is nothing for an upload tool (especially a phone's file picker, which usually can't upload a folder's structure) to get wrong. Just put all 13 files in the same place, wherever that is.

## Running it locally

Because the game uses native ES modules (`<script type="module">`), you can't just double-click `index.html` — browsers block module imports over the `file://` protocol. Serve the folder instead:

```bash
# from inside the folder that contains index.html
python3 -m http.server 8000
# then open http://localhost:8000 in your browser
```

Any static server works (`npx serve`, VS Code's "Live Server" extension, etc.) — the game has no server-side code and no dependencies to install.

Three.js itself (and its optional post-processing/environment add-ons — see "Graphics upgrade" below) is loaded at runtime from a CDN (jsDelivr) via an import map in `index.html`, so you need an internet connection the first time each browser loads it (it's cached after that). If you'd rather have it fully offline, download `three.module.js` (v0.160.0) from https://unpkg.com/three@0.160.0/build/three.module.js, save it next to the other files as `three.module.js`, and change the import map in `index.html` from the jsDelivr URL to `"./three.module.js"`.

## Publishing to GitHub Pages

### Option A — upload through the GitHub website (works fine from a phone)

1. On GitHub, tap **New repository**, give it a name (e.g. `jungle-rush`), and create it (public, leave "Add a README" unchecked — start empty).
2. Unzip `jungle-rush.zip`. You'll see 13 files — `index.html`, `style.css`, `README.md`, and 10 `.js` files — all sitting loose, with **no folder** around them.
3. On the new repo's page, tap **Add file → Upload files**.
4. Select **all 13 files at once** (use "select all" in your file picker) and upload them in a single commit. Do not upload them one at a time in separate commits, and don't create a folder for them — they all go straight into the repo's root, side by side.
5. Go to **Settings → Pages**.
6. Under "Build and deployment" → **Source**, choose **Deploy from a branch**. Under "Branch", pick `main` and the folder **`/ (root)`**. Tap **Save**.
7. Wait 1–2 minutes, then open **Settings → Pages** again — it will show "Your site is live at `https://<username>.github.io/<repo>/`" with a recent timestamp. Open that link.

### Option B — push with git

```bash
# from inside the unzipped folder (the one containing index.html)
git init
git add .
git commit -m "Jungle Rush: procedural graphics upgrade"
git branch -M main
git remote add origin https://github.com/<username>/<repo>.git
git push -u origin main
```
Then do steps 5–7 above (Settings → Pages → Deploy from branch `main`, folder `/ (root)`).

### If the page gets stuck on the "Loading jungle..." screen and never moves

This almost always means one of the `.js` files (most often `main.js`) is coming back 404 from the live site, which silently stops the whole script before it ever updates the loading bar. To check: open `https://<username>.github.io/<repo>/main.js` directly in your browser.

- **If it shows actual JavaScript code** → the file's fine; the problem is something else (see below).
- **If it shows a GitHub 404 page** → the file isn't where the site expects it. The most common cause is a folder getting created by accident during upload (e.g. the files ended up inside a `jungle-rush/` or `js/` subfolder instead of the repo root). Open the repo's file list on GitHub: you should see `index.html`, `main.js`, `world.js`, etc. **directly** in the list — not sitting inside another folder. If you do see them inside a subfolder, delete that folder and re-upload all 13 files straight into the root in one go (step 4 above).

Other things worth checking if it's still stuck after that:
- Give GitHub Pages a minute or two after any new upload, and hard-refresh the page (or reload in a private/incognito tab) — it can cache briefly.
- Open the page on a different network (e.g. switch from mobile data to Wi-Fi or vice versa). A small number of networks/firewalls block `cdn.jsdelivr.net`, which is where Three.js (and its add-ons) load from; if that's blocked, the loading screen will also hang. A different network ruling this in or out takes 10 seconds and tells us which of the two problems it is.
- On desktop, press F12 (or right-click → Inspect) and look at the Console tab for a red error — it will name the exact file or URL that failed, which is the fastest way to pin this down if the steps above don't resolve it. If you see a warning that starts with "Post-processing addons unavailable, falling back to plain rendering" that's expected-safe: the game detected a problem loading the optional cinematic effects and intentionally fell back to plain rendering rather than breaking. Everything else should still work; see "Graphics upgrade" below.

No build step, bundler, or `npm install` is ever needed — the committed files *are* the deployed site.

## Controls

**Desktop:** ← / → or A / D to change lanes · ↑ / W / Space to jump · ↓ / S to slide · Esc to pause
**Mobile:** swipe left/right to change lanes, swipe up to jump, swipe down to slide

## Project structure

All files sit together at the same level — no folders:

```
index.html   – page shell, UI markup, import map
style.css    – all UI styling (menu, level select, HUD, pause, level complete, game over, graphics setting, vignette)
config.js    – shared tunable constants (speeds, lane positions, timings, the 5-level list)
quality.js   – Low/Medium/High graphics presets (shadow resolution, post-processing, foliage density, fog distance)
textures.js  – procedural "PBR-style" texture generator: canvas-drawn + derived normal/roughness maps for bark, leaves, rock, wood, mud, cloth, skin, coins, water — no image files, everything is code
world.js     – procedural jungle: textured ground/path, billboard-leaf trees with wind sway, rocks, ferns, fallen-leaf decals, decorative streams/footbridges, sunbeam shafts, lighting, fog, segment recycling
player.js    – jointed explorer character (hips/spine/arms/legs/face) with cloth/skin textures, idle showcase pose, run/jump/slide animation, collision box
obstacles.js – 5 obstacle types (log, rock, wooden barrier, mud pit, hanging branch) with wood/rock/mud textures, spawning & pooling, density scales per level
coins.js     – rotating, textured gold coin spawning, arcs/trails, collection, pooling
ui.js        – DOM wiring for menu / level select / HUD / pause / level-complete / game-over / settings screens (incl. the graphics quality control)
audio.js     – fully procedural WebAudio sound effects, ambient jungle bed and generative music (no audio files)
main.js      – game loop, state machine, level progression, input handling, camera rigs, scoring, save system, renderer/post-processing setup
```

## Implemented features

- Third-person chase camera during gameplay that follows lane changes and jump height, plus a separate slow-orbiting "showcase" camera that frames the character on the menu, level-select and level-complete screens
- Procedural tropical environment, now with real surface detail instead of flat colors: a hand-painted-style dirt path and grass with a derived normal/roughness map (puddles actually catch a highlight), bark-textured trees whose canopy is built from alpha-cutout leaf-card billboards (merged into one draw call per tree) instead of solid low-poly blobs, rock-textured boulder clusters, fern/grass billboard blades, fallen-leaf decals scattered near the path, occasional decorative side-streams with mossy banks and small wooden footbridges, soft additive sunbeam shafts through canopy gaps, and gentle wind sway on tree canopies and ferns
- Cinematic rendering pass: ACES filmic tone mapping, a procedurally-generated (zero-download) PMREM environment map for believable reflections/highlights on coins, water and wet mud, optional bloom and screen-space ambient occlusion post-processing, and a pure-CSS vignette/color-grade overlay
- A **Graphics** setting (Low / Medium / High) in Settings, saved with your progress, that scales shadow resolution, post-processing (bloom/SSAO), foliage density and pixel ratio — Low stays close to the original lightweight performance profile, High spends the extra budget on the effects above
- A fully jointed explorer character — separate hip/thigh/knee/shin/boot and shoulder/upper-arm/elbow/forearm/hand pivots on each limb, plus a face (eyes, brows, nose, jaw) — now with woven-cloth and skin-toned procedural textures instead of flat color, so running, jumping and sliding move like an actual rigged body instead of a single rigid mesh. Running uses phase-based opposite arm/leg swing with knee bend and a torso counter-twist, jumps tuck the knees mid-air and add a landing squash, and the character stands and breathes naturally (weight shift, head turn, idle sway) when it's just posing rather than running
- On the main menu and level-select screens, the character turns to face the camera and stands in a relaxed idle pose instead of just sitting off-screen
- 5-level progression (Trailhead → Deep Thicket → River Crossing → Ruins Run → endless Jungle Gauntlet), each with its own target distance, speed curve and obstacle density; levels unlock in order as you clear the one before, with progress saved
- Level-select screen showing all 5 levels with locked/unlocked state, and a level-complete screen (score/distance/coins, "next level unlocked" badge, Next Level / Replay / Levels buttons) shown when you reach a level's target distance
- In-HUD level name and a progress bar toward the current level's target (an animated striped bar for the endless final level)
- Three-lane movement with smooth tweened lane switching, swipe or keyboard controls
- 5 distinct obstacle types with real AABB collision (log/barrier/mud require a jump, hanging branch requires a slide, boulder cluster requires a lane change) — obstacle layout always guarantees at least one open lane, and obstacle density increases with each level
- Rotating gold coins with an engraved texture, including reward trails placed in the lane left open next to an obstacle, plus arched coin patterns
- Endless procedurally generated world via object pooling/recycling (ground, obstacles, coins) — no unbounded memory growth
- Gradually increasing speed over a run, tuned per level
- Full UI flow: main menu, level select, settings (music/SFX toggle + volume + graphics quality), gameplay HUD, pause menu (with a shortcut back to level select), level-complete screen, game-over screen with new-best indicator
- Procedural WebAudio sound effects (jump, slide, coin, collision, footsteps) and a generative ambient/music bed — mute and volume controls, no external audio files
- localStorage save for best score, total coins, unlocked levels and graphics quality, persisted across sessions
- Responsive layout for both desktop and mobile touch

## Known limitations

- **This is a procedural-realism upgrade, not a swap to real art assets.** The brief that prompted this update asked for photorealistic GLB character/foliage models and photographed PBR textures; the sandbox this was built in has no general internet access (confirmed by testing — git clone, npm, and direct downloads were all blocked), so no real model or texture file could be fetched from anywhere (Sketchfab, Poly Haven, Mixamo, etc.). Everything here is still code-generated: canvas-drawn color/normal/roughness maps, alpha-cutout billboard "cards" for foliage instead of a sculpted mesh, and a GPU-generated (not downloaded) environment map for reflections. It looks substantially less flat/plasticky than the previous flat-color version and should read as a believable stylized jungle, but it is not photographic realism, and the character is still built from primitive capsule/box geometry, not a rigged GLB model. If you do want real assets, the cleanest path is: get a rigged humanoid GLB (e.g. a Mixamo export) and some CC0 tree/rock/ground texture sets (e.g. Poly Haven, Quaternius), send them over, and the loading code (`GLTFLoader` in `player.js`/`world.js`) can be built around the actual files.
- **The cinematic post-processing (bloom, SSAO, the environment map) could not be visually tested in a live browser.** This sandbox also has no way to load Three.js itself from its CDN, so there was no way to actually run the game and look at it before sending it to you. Every file was checked for real syntax correctness (a true ES-module parse, not just a text scan) and the game logic was reviewed by hand against the original, untouched systems (lane positions, collision boxes, obstacle/coin spawn math) to confirm nothing gameplay-relevant changed. But the three.js add-on import paths used for bloom/SSAO (`three/addons/postprocessing/...`, `three/addons/environments/RoomEnvironment.js`) are based on the standard three.js r160 layout and were not confirmed to resolve correctly against the live CDN. **This has been made safe deliberately:** if any of those add-ons fail to load for any reason, the game detects it, prints one console warning, and falls back to plain rendering — it will not break the game, just lose the extra visual polish. Please actually open the page and tell me if you see that console warning, or if graphics look off in a specific way; it'll be a quick fix either way.
- Three.js (and its optional add-ons) load from a CDN at runtime (see "Running it locally" above for an offline alternative).
- Audio is generated with the WebAudio API rather than produced from recorded samples — it keeps the project asset-free, but it's synthesized "jungle" ambience rather than real field recordings.
- Performance has not been profiled on real Android hardware (no physical device or emulator was available in this sandbox either). The **Low** graphics preset is designed to stay close to the original lightweight profile (shadows off, no post-processing, lighter foliage) specifically so there's a safe fallback if High/Medium run poorly on a given phone — if it's still sluggish on a particular device, that's useful to know and easy to tune further.
- Existing save files from before this update (`jungleRush.save.v2`) carry over — the new `graphics` field was added additively with a default, so old saves keep their best score/coins/unlocked levels and simply start on Medium graphics.
