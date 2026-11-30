# Jungle Rush

A real, playable 3D endless runner built with Three.js / WebGL2 — no game engine, no build step. The environment, obstacles, coins and UI are generated procedurally in code; the running character can now additionally use your real Mixamo FBX animations (Fast Run / Jump / Running Slide), and a few ground-level plants use your real photographed leaf/flower textures. Everything is described in detail below, including exactly what could and couldn't be verified in the sandbox this was built in.

## This round's follow-up fixes (after your screenshot)

Your screenshot of the live site showed the old primitive character (not the FBX one) and a thin, sparse-looking tree line with no visible bridge. Two different problems, handled two different ways:

- **The jungle itself was genuinely too sparse, and this was a real gap in the previous pass — fixed directly in code, no asset needed:** the ground apron (`GROUND_WIDTH` in `config.js`) was widened from 16 to 40 units, and a second, cheap "backdrop forest" layer (two `InstancedMesh` draw calls per segment — simple low-poly trunk+canopy shapes, no textures) now fills the band between the near-zone trees and the new, much-further-out horizon, so the jungle reads as continuously dense instead of stopping at a visible edge. Bridge/stream frequency was also raised (roughly 2–3x more likely per stretch of path than before), and the dirt road texture now has branching dry-crack lines, exposed root ridges crossing the path, and more mud/pothole patches — a visibly worn, "broken" trail instead of a clean painted strip. None of this needed Blender or new assets; it's all in `world.js`/`quality.js`/`config.js`.
- **The FBX character not appearing is almost certainly a deployment problem, not a code problem — see the folder-structure warning right below.** This project now ships an `assets/` folder (the FBX files + foliage photos), and a flat phone-style file upload silently drops subfolders, which makes the game 404 on every FBX file and fall back to the safe default character with no visible error. To check this yourself in 10 seconds on your phone: open `https://<your-site>/assets/character/fast_run.fbx` directly in the browser. If it downloads/plays, the folder made it up fine and the problem is something else (tell me what the on-screen badge below says). If it 404s, re-publish using git (Option B) or a full folder drag-drop instead of the file picker.
- **New: a small on-screen badge**, bottom-left corner, appears for a few seconds every time you start a run — "3D Character: ON (FBX)" in green if your real animation loaded, or "3D Character: OFF (check assets/character/*.fbx)" in orange if it fell back. This needs no devtools/console — just look at the corner of the screen right after the loading bar finishes, on any device including a phone.

## ⚠️ This version has subfolders — upload instructions changed

The previous version of this project was intentionally "13 flat files, no folders" so it could be uploaded from a phone's file picker in one step. **That's no longer possible**, because your real FBX character animations and leaf/flower photos are binary asset files that the game loads from fixed relative paths (`./assets/character/...`, `./assets/foliage/...`), and a flat file-picker upload on a phone cannot recreate a folder structure. The project is now:

```
index.html, style.css, README.md, *.js   (loose, at the root — same as before)
assets/character/fast_run.fbx
assets/character/jump.fbx
assets/character/running_slide.fbx
assets/foliage/*.png   (9 files)
```

**Publish it with git (Option B below) or GitHub Desktop** — either preserves folders correctly. If you only have a phone and must use the GitHub website's drag-and-drop uploader, drag the whole unzipped folder (not individual files) into the upload area — modern GitHub's drag-and-drop does preserve folder structure, unlike the "choose files" button.

## Running it locally

Because the game uses native ES modules, you can't just double-click `index.html`. Serve the folder instead:

```bash
# from inside the folder that contains index.html
python3 -m http.server 8000
# then open http://localhost:8000 in your browser
```

Three.js itself (and its optional post-processing add-ons) still loads at runtime from a CDN (jsDelivr) via the import map in `index.html` — see the previous version's note on vendoring `three.module.js` locally if you want it fully offline. The FBX files and foliage photos, by contrast, are **not** CDN-dependent — they ship inside the project in `assets/`.

## Publishing to GitHub Pages

### Option A — GitHub website, drag-and-drop the whole folder

1. Create a new empty repo on GitHub.
2. Unzip the delivered package. Open the repo's **Add file → Upload files** page, then **drag the entire unzipped folder** (the one containing `index.html` and `assets/`) onto the drop area — do this as a folder drag, not by clicking "choose your files" and multi-selecting, which flattens everything and loses the `assets/character/` and `assets/foliage/` subfolders.
3. Commit, then **Settings → Pages → Deploy from a branch → `main` / `/(root)`**.

### Option B — push with git (most reliable, recommended)

```bash
# from inside the unzipped folder (the one containing index.html)
git init
git add .
git commit -m "Jungle Rush: real FBX character + real foliage photos"
git branch -M main
git remote add origin https://github.com/<username>/<repo>.git
git push -u origin main
```
Then **Settings → Pages → Deploy from a branch → `main` / `/(root)`**.

### If the page hangs on "Loading jungle..." or the character looks wrong

- Open `https://<username>.github.io/<repo>/assets/character/fast_run.fbx` directly — if it 404s, the `assets/` folder didn't upload correctly (see the folder-structure warning above); re-upload with git instead of the file picker.
- Open the browser console (F12). `[player] real FBX character unavailable, using procedural character: ...` is an **expected, safe** fallback message — it means the FBX files didn't load for some reason (missing folder, blocked request, or a genuinely incompatible rig) and the game is deliberately using the original jointed-primitive character instead of crashing. The game is still fully playable either way.
- `[world] real foliage texture missing/failed to load, that card renders blank: assets/foliage/...` is the same kind of safe fallback for the photo leaf/flower cards — one billboard renders untextured instead of the whole scene breaking.

## Controls

**Desktop:** ← / → or A / D to change lanes · ↑ / W / Space to jump · ↓ / S to slide · Esc to pause
**Mobile:** swipe left/right to change lanes, swipe up to jump, swipe down to slide

## Project structure

```
index.html         – page shell, UI markup, import map
style.css          – all UI styling
config.js          – shared tunable constants (speeds, lanes, timings, 5-level list)
quality.js         – Low/Medium/High graphics presets
textures.js        – procedural canvas-generated "PBR-style" textures (bark, leaf, rock, wood, mud, cloth, skin, coin, water)
world.js           – procedural jungle environment + real-photo foliage cards (see "Asset Inventory")
player.js          – jointed procedural character, now with an optional real-FBX-character upgrade layer (see below)
characterFBX.js    – NEW: loads/validates/retargets your Fast Run / Jump / Running Slide FBX files
obstacles.js       – 5 obstacle types, spawning & pooling
coins.js           – coin spawning, collection, pooling
ui.js              – DOM wiring for all screens
audio.js           – procedural WebAudio sound effects & music
main.js            – game loop, state machine, levels, input, camera, scoring, save system, renderer
assets/character/  – NEW: your Fast Run / Jump / Running Slide FBX files
assets/foliage/    – NEW: 9 real-photo leaf/flower sprites cut from your shrub/dandelion/weed texture packs
```

## What changed in this pass (asset integration)

This pass is additive on top of the previous procedural-realism upgrade: **nothing about lane positions, collision boxes, obstacle/coin spawn logic, scoring, save data, controls, menus, pause, or game-over was touched.** The only things that changed are what the character and a few background plants *look like*, and both changes have a verified-safe fallback if their asset files are ever missing.

### 1. Character: real Mixamo FBX animation (Fast Run / Jump / Running Slide)

- All three `.fbx` files were inspected directly (binary header + embedded bone/clip names) without needing a browser: all three are valid binary FBX files (`Kaydara FBX Binary` header), all three share an **identical 66-bone `mixamorig:` skeleton** (diffed byte-for-byte across all three files' bone-name lists — zero differences), and each contains the expected two animation stacks (a `Take 001` placeholder plus the real `mixamo.com` clip). This is exactly what cross-file animation retargeting requires, so the three clips are safe to apply to one shared skeleton.
- `characterFBX.js` loads each file, picks the real clip (not the `Take 001` stub), hides the Mixamo joint-preview helper mesh that ships inside these exports, strips the horizontal root-motion baked into the Hips bone (so the character doesn't physically walk forward inside its own local space — the existing gameplay math already moves the whole character), and rescales/repositions the model so its feet sit exactly at y = 0 at a fixed height, matching where the procedural character stands.
- `player.js` tries this once at startup (`_tryUpgradeToRealCharacter`). If it succeeds, the real rigged model replaces the procedural primitive character visually and cross-fades between run/jump/slide clips in sync with the existing gameplay timers (`JUMP_DURATION`/`SLIDE_DURATION`) so the animation speed always matches how long the jump/slide actually lasts. **If it fails for any reason — no network, a bad file, an incompatible rig — it fails silently into the untouched procedural character**, which was never removed and still does 100% of the lane/collision math regardless of which one is visible.
- Collision (`getBoundingBox()`) is completely unchanged and still comes from the original procedural timers — visual upgrade only, hitbox fairness is unaffected.

### 2. Environment: real photographed foliage (shrub / dandelion / weed)

You sent 3 usable `*_4k.blend.zip` packs (`shrub_04`, `dandelion_01`, `weed_plant_02`) this round (plus 8 more named in your spec that haven't arrived yet — see "Asset Inventory" below for what happens when they do). Each pack contains a `.blend` 3D model (**not usable — see below**) plus a `textures/` folder with a photographed diffuse image and a matching alpha cutout mask. Those two are ordinary JPG/PNG files, fully usable, so:

- A script examined each image's alpha channel, automatically found each individual leaf/flower silhouette within the photographed sheet (these packs photograph several leaves/flowers together on one sheet, meant to be mapped onto a real 3D leaf mesh), and cropped out the clean ones. From the 3 packs this produced **9 usable sprites**: 5 shrub leaves, 3 dandelion flower/bud variants, 1 weed leaf. A few low-quality crops (overlapping debris, bare stem fragments) were discarded rather than used — not every blob the alpha channel marks "opaque" is a clean, recognizable shape.
- Each sprite was baked into one small straight-alpha RGBA PNG (≤640px on its long side — well under the "avoid unnecessary high-res" 1K/2K guidance) living in `assets/foliage/`, one HTTP request and one texture per sprite instead of needing a separate alpha-map file.
- `world.js` uses these exactly like its existing procedural fern/leaf-decal billboards (a flat alpha-cutout plane, same wind-sway animation) — they're mixed in as extra variety alongside the procedural trees/ferns/rocks, never replacing them, so the environment is more varied without losing density if a texture file is ever missing.

## Asset Inventory (what was sent, what was usable, what wasn't, and why)

| Asset | Type | Result | Reason |
|---|---|---|---|
| `Fast_Run.fbx` | Character animation | ✅ Used | Valid FBX, 66-bone `mixamorig:` skeleton, real `mixamo.com` clip confirmed — loaded directly, no conversion needed |
| `Jump.fbx` | Character animation | ✅ Used | Same skeleton confirmed identical to Fast_Run.fbx — safe to retarget |
| `Running_Slide.fbx` | Character animation | ✅ Used | Same skeleton confirmed identical to Fast_Run.fbx — safe to retarget |
| `shrub_04_4k.blend` (inside `shrub_04_4k.blend.zip`) | 3D model | ❌ Not usable | `.blend` cannot be loaded by Three.js in any form, and this sandbox has no Blender and no network access to fetch one or any FBX/glTF converter — exactly the constraint your own spec flagged in advance |
| `shrub_04_4k.blend.zip` → `textures/shrub_04_diff_4k.jpg`, `..._alpha_4k.png` | Photo texture | ✅ Used (partially) | Ordinary JPG/PNG — 5 clean individual leaf cutouts extracted and integrated as billboard decoration |
| `shrub_04_4k.blend.zip` → `textures/shrub_04_nor_gl_4k.exr`, `..._rough_4k.exr` | Normal/roughness map | ❌ Not usable | `.exr` (OpenEXR) isn't decodable by this sandbox's available tools (no OpenEXR Python binding, no ImageMagick EXR delegate, no imageio-freeimage plugin, and no network to fetch one) — the leaf billboards use a flat roughness value instead, same as the existing procedural leaf cards |
| `dandelion_01_4k.blend.zip` | 3D model + textures | Same pattern as shrub_04 | `.blend` unusable; `diff`/`alpha` JPG/PNG → 3 usable sprites extracted; `.exr` maps unusable |
| `weed_plant_02_4k.blend.zip` | 3D model + textures | Same pattern as shrub_04 | `.blend` unusable; `diff`/`alpha` → 1 usable sprite extracted (its `mask_4k.png` wasn't present in this particular pack); `.exr` maps unusable |
| `anthurium_botany_01`, `island_tree_03`, `aerial_rocks_04`, `grass_medium_01`, `rock_05`, `forest_leaves_03`, `forest_leaves_04`, `dead_tree_trunk_02`, `rock_moss_set_02` | 3D models (named in your spec) | **Not received yet** | You said more files are coming — nothing to inventory until they arrive. When you send them, they'll go through this same process automatically: `.blend` will need the same Blender step (see below), any plain JPG/PNG/`.glb`/`.gltf` inside them will be checked and used the same way the shrub/dandelion/weed textures were |
| `weed_plant_02_4k.blend.zip`'s `.blend.zip` general format | — | Confirmed pattern | All 3 packs follow the identical Poly Haven convention: one `.blend` + `textures/{diff.jpg, alpha.png, mask.png, nor_gl.exr, rough.exr}` — this is now a known, handled pattern for anything else you send in the same format |

**The hard, unavoidable limitation, stated plainly:** nothing can turn a `.blend` file into renderable 3D geometry inside this sandbox. There is no Blender installed, no `FBX2glTF`/`assimp`/`gltf-pipeline`/`obj2gltf` converter, no Python `bpy`, and (separately, and re-confirmed again this round) no general internet access to fetch any of those or to download a pre-made `.glb` replacement — direct tests against jsDelivr, unpkg, GitHub raw content, and the npm registry were all refused by the sandbox's network policy (403, "host not allowed for this session"). **The one thing that *would* unblock the 3D geometry from these packs** is exporting them to `.glb`/`.gltf` yourself in Blender (File → Export → glTF 2.0, with "Include Textures" on) and sending those `.glb` files instead — Three.js's `GLTFLoader` can load those directly, with no further conversion step, and nothing else about this project would need to change to use them.

## What was and wasn't actually tested

Being direct about this, as asked:

- **Tested, with evidence, without needing a browser:** every `.js` file (old and new) was parsed with Node's real ES-module parser (not a lenient text scanner) and confirms zero syntax errors. The three FBX files' binary headers and embedded bone/animation-stack names were read directly and cross-diffed to confirm the shared-skeleton assumption the animation code depends on. Every changed line in `player.js` and `world.js` was reviewed line-by-line against the previous working version to confirm the only changes are new, clearly-fenced optional code paths (`if (this.useReal...)`, new standalone functions) — nothing in the existing procedural character, collision, scoring, or spawn logic was deleted or altered. The foliage photo packs' actual image contents were opened and visually inspected (not assumed from filenames) before deciding which crops were clean enough to use.
- **Not tested, and this needs to be said plainly: the game was not run in a live browser.** This sandbox has no general internet access, and the game's own `index.html` loads Three.js itself from a CDN (jsDelivr) at runtime — the same network restriction that blocks fetching a Blender/converter tool also blocks loading Three.js here, so there was no way to actually open the page, see the character, or watch the foliage render before sending this to you. This matches the previous round's limitation exactly and hasn't changed. Please open the published GitHub Pages link yourself and check: does the FBX character appear instead of the blocky primitive one, do the shrub/dandelion/weed leaves show up without looking stretched or mispositioned, and does the browser console show either of the two safe-fallback warnings described above (if so, that tells us exactly which asset didn't load and why).
- Mobile/Android performance also still hasn't been profiled on a real device, for the same reason as before (no device or emulator available here). The FBX files add roughly 5.5 MB and the foliage sprites about 1.7 MB of one-time (cached) download — on top of the previous all-procedural build, this is the main thing worth watching on a slow connection; everything after the first load is served from the browser cache.

## Known limitations carried over from the previous pass

- The environment's trees, rocks, ground and most foliage are still procedurally generated (canvas-drawn textures + billboard cards), not sculpted models — this round added a handful of real-photo leaf/flower billboards on top, it didn't replace the whole environment with downloaded models, because (as above) no `.blend` geometry could be converted.
- Three.js and its optional post-processing add-ons still load from a CDN at runtime; see "Running it locally" for the offline-vendoring option.
- Audio remains fully synthesized (WebAudio), not recorded samples.
- Existing save files (`jungleRush.save.v2`) carry over unchanged — this pass added no new save fields.
