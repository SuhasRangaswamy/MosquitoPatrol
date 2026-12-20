# Proposal: Mosquito Patrol in the browser

> **Living document.** This plan changes as development goes on. Update the status table, the decision log and the environment snapshot whenever something changes. Don't let the plan go stale while the code moves.

| | |
|---|---|
| Status | Phase 1 (2D port, M1–M4) implemented 2026-12-07 and smoke-tested in Edge; M7 (3D groundwork), M9 stage 1 (detailed plane), M10 stage 1 (detailed room), M11 stage 1 (detailed mosquito and effects) and M12 (performance and polish) implemented 2026-12-07; project README with screenshots added 2026-12-13. Still to do: Chrome test (D3), fullscreen button, M5 and M6, M8 mood board, and the optional stage 2/3 assets |
| Created | 2026-12-06 |
| Target browsers | Microsoft Edge and Google Chrome (desktop; touch through DevTools emulation) |
| Location | `web/` in this repo, alongside the Godot project (which stays as it is) |

---

## 1. Goal

Ship a browser version of Mosquito Patrol that plays the same as the Godot prototype: the same room, plane, mosquitoes, rules and difficulty curve. It must run in current Edge and Chrome with no plugins and no install, and accept both mouse and touch input.

**Out of scope for the first release:** new gameplay features, sound, real art, and other browsers. Firefox and Safari will probably work, but nobody tests them.

**Phase 2 (after the first release):** replace the flat shapes with detailed 3D models of the plane, the mosquitoes and the house, rendered in the browser. Gameplay stays the same. See section 10.

**Phase 3 (proposed 2026-12-17):** true 3D gameplay, with a chase camera following the plane through a multi-room home and flight dynamics. Planned separately in `web3d/PROPOSAL.md`.

---

## 2. Development environment (checked 2026-12-06)

These are the tools installed on the development machine right now. Development and testing use these versions. When a tool is upgraded, re-check it and update this table.

| Tool | Installed version | Role in this plan |
|---|---|---|
| Microsoft Edge | **158.0.4370.45** (`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`) | Main test browser |
| Google Chrome | **159.0.8154.108** (`C:\Program Files\Google\Chrome\Application\chrome.exe`, installed 2026-12-17 with winget) | Required target; second test browser (D3) |
| Python | **3.8.5** | Local static file server (`python -m http.server`) |
| Git | **2.29.2.windows.2** | Version control |
| winget | **v1.30.310** | Can install Chrome or Node if we decide to |
| Node.js / npm | **not installed** | Only needed if we adopt a toolchain (D2) or automated browser tests (M5) |
| Godot | **4.7.2 zip in Downloads, not extracted; no export templates** | Only relevant for option B (section 3) |
| VS Code | not on PATH | Any editor works |

How to re-check (PowerShell):

```powershell
(Get-Item "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe").VersionInfo.ProductVersion
(Get-Item "$env:ProgramFiles\Google\Chrome\Application\chrome.exe").VersionInfo.ProductVersion
python --version; git --version; node --version
```

**What this means for the plan:** Python and Edge are already installed. That is enough to build and play-test a browser game with **no new installs**, as long as we write plain JavaScript that runs without a build step. Chrome is the one gap. Edge and Chrome use the same engine (Chromium), but the requirement names Chrome, so we should test in real Chrome before release.

---

## 3. Approach options

| | A. Rewrite natively in JavaScript + Canvas 2D (**recommended**) | B. Export the Godot project to Web | C. Rewrite on a framework (Phaser, PixiJS) |
|---|---|---|---|
| Effort | Small. The game is about 300 lines of GDScript and every visual is simple shapes drawn in code, which map one-to-one onto Canvas 2D calls | Very little code, but setup: extract Godot, download export templates (~1 GB), create a Web export preset | Medium: learn the framework, then rewrite |
| Download size and startup | A few KB, starts instantly | Tens of MB of WASM, noticeable loading screen | ~1 MB library plus game |
| Tools needed now | None (Edge + Python already installed) | Godot 4.7.2 editor plus templates | Node/npm or a CDN copy |
| One codebase for both versions? | No: game logic exists twice (GDScript and JS) | **Yes**, the same project | No |
| Fits "separate folder for the browser version" | Yes, natively | Partly: `web/` would hold only the build output | Yes |
| Debugging in the browser | Full DevTools: readable source, breakpoints | Hard (compiled WASM) | Good |
| Risk | Rules can drift between the two versions over time | Godot web quirks: audio unlock, threads need cross-origin isolation headers unless exported single-threaded | Overkill for this scope |

**Recommendation: option A.** The game is tiny, already draws everything in code, and Canvas 2D has a direct equivalent for every Godot draw call it uses (`draw_rect`, `draw_circle`, `draw_line`, `draw_colored_polygon`). It needs no new installs, gives the best load time, and is the easiest to debug in Edge/Chrome DevTools. To limit rule drift, all tuning numbers go in one `config.js` that mirrors the Godot constants (section 5).

Option B stays open as a fallback (decision D1). If keeping one codebase becomes more important than load size, we can export Godot to `web/godot-export/` later without touching the native port.

---

## 4. Target folder layout (option A)

```
web/
├── PROPOSAL.md        this document
├── README.md          how to run and test (written in M1)
├── index.html         one <canvas>, loads src/main.js as an ES module
├── style.css          full-window letterboxing, touch-action: none
└── src/
    ├── main.js        boot: canvas setup, scaling, game loop (requestAnimationFrame)
    ├── config.js      every tuning constant, mirroring the Godot values
    ├── game.js        port of game.gd: state, spawner, difficulty ramp, scoring, lives, restart
    ├── player.js      port of player.gd
    ├── bullet.js      port of bullet.gd
    ├── mosquito.js    port of mosquito.gd
    ├── room.js        background drawing (game.gd _draw)
    ├── hud.js         score, lives and game-over text drawn on the canvas
    ├── input.js       Pointer Events → logical 1280×720 coordinates
    └── storage.js     high score in localStorage
```

The layout will change as needed. Record changes in the decision log.

**Prepare for phase 2 now:** keep game logic and drawing apart. Entities hold only state (position, velocity, `dead`, animation time) and never call `ctx` themselves. All Canvas 2D drawing lives in one renderer (`room.js`, `hud.js` and a small `render2d.js` that draws the entities). Phase 2 then adds a `render3d/` folder with the same interface, and the game logic does not change (section 10.3).

---

## 5. Mapping from Godot to the browser

| Godot (current) | Browser (planned) | Notes |
|---|---|---|
| `scenes/main.tscn` + `game.gd` on a Node2D | `index.html` + `main.js` creating a `Game` | |
| `_process(delta)` | `requestAnimationFrame` loop; `delta = (now - last) / 1000`, **capped at 0.05 s** | The cap stops a "teleport" after a tab switch |
| Scene tree + groups `player` / `bullet` / `mosquito` | Plain arrays in `Game`: `bullets[]`, `mosquitoes[]`, one `player` | Groups were only used for lookups and clearing |
| `Area2D` + `CircleShape2D` overlap | Circle-to-circle distance check each frame after movement. Radii: player 28, bullet 7, mosquito 12 (20 in Godot; see the change log, 2026-12-17) | Same rules: bullet kills mosquito (+10); mosquito touching plane costs 1 life |
| Signals (`fire`, `killed`, `hit_player`) | Direct method calls or callbacks from `Game` | Keep the "only `game` coordinates" rule from the Godot design |
| `queue_free()` | Set a `dead` flag, remove dead objects from arrays at the end of the frame | Use the flag to fix known issue 4 (one bullet killing two mosquitoes) |
| `_input` mouse events (touch emulated as mouse) | **Pointer Events** (`pointerdown/move/up`) with `setPointerCapture`; CSS `touch-action: none` | One code path for mouse, pen and touch |
| `stretch/mode = canvas_items`, 1280×720 | Canvas backing store 1280×720 × `devicePixelRatio`, scaled with CSS to fit the window and keep the aspect ratio (letterbox) | Map pointer coordinates back into 1280×720 space |
| `Label` HUD with outline | `ctx.fillText` + `ctx.strokeText` (white fill, black outline, 36/56 px) | The `♥` glyph renders correctly in Edge/Chrome system fonts |
| `ConfigFile` at `user://save.cfg` | `localStorage["mosquitoPatrol.highScore"]` | Read and write inside try/catch (storage can be blocked) |
| `randf`, `randf_range` | `Math.random()`, with an optional seed through `?seed=` for repeatable tests | |

Constants carried over unchanged into `config.js`: plane speed 900, fire interval 0.3 s, finger offset (0, −90), bounds x 60–560 / y 60–580, bullet speed 900, first spawn 1.0 s, spawn interval `max(0.35, 1.2 − t·0.01)`, mosquito speed `min(400, 160 + t·2)`, wobble ±40 px at 6 rad/s, 3 lives, 10 points per kill.

---

## 6. Milestones

Every milestone ends with a manual test pass in **Edge 158** (and Chrome once D3 is settled), using the checklist in section 7.

| # | Milestone | Done when | Status |
|---|---|---|---|
| M0 | Environment and approval | This proposal approved; D1–D3 decided; Chrome available for testing | ☐ |
| M1 | Skeleton | `web/index.html` serves locally; canvas letterboxes at any window size; the room background draws pixel-matched to the Godot version; `web/README.md` written | ☑ |
| M2 | Entities | Plane follows mouse/touch with the finger offset and bounds; auto-fire; mosquitoes spawn, wobble and leave the screen; collisions work | ☑ |
| M3 | Gameplay parity | Score, lives, HUD, difficulty ramp, game over, tap to restart, high score kept across reloads. **Plays the same as the Godot build** | ☑ |
| M4 | Browser polish | Pause when the tab is hidden (`visibilitychange`); crisp rendering on high-DPI screens; optional fullscreen button; known issues 1–4 fixed (D4) | ◐ done 2026-12-17; real fullscreen not yet tried in a normal browser window |
| M5 | Automated smoke tests *(optional)* | Install Node LTS + Playwright; tests run against the installed browsers through `channel: "msedge"` and `channel: "chrome"`; scenarios: page loads with no console errors, canvas renders, score goes up, game over and restart | ☐ |
| M6 | Hosting | GitHub Pages, deployed from `web/` by `.github/workflows/pages.yml` on every push to main (the workflow stamps `BUILD` in `index.html` with the commit id and leaves out `serve.py`). Needs Settings > Pages > Source: GitHub Actions, once | ✅ live at https://suhasrangaswamy.github.io/MosquitoPatrol/ since 2026-12-17 (checked: 3D renders, versioned scripts, missile mode works, no console errors) |
| M7–M12 | Phase 2: 3D visuals | See section 10.6 (M7 and M12 done; M9, M10 and M11 stage 1 done; M8 partly) | ◐ |

---

## 7. Testing

**Run locally** (no installs needed; ES modules need http://, not file://):

```powershell
python -m http.server 8000 --directory web
```

Then open `http://localhost:8000` in Edge, and in Chrome.

**Browser matrix**

| Browser | Version | Input tested |
|---|---|---|
| Edge | 158.0.4370.45 (installed) | Mouse; touch through DevTools → Toggle device emulation |
| Chrome | 159.0.8154.108 (installed 2026-12-17) | Headless smoke run passed (3D and 2D). Mouse and touch by hand, and a real window at 1080p: not yet tested |

**Manual checklist** (adapted from `docs/08-tuning-and-extending.md` §8.4):

- [ ] Page loads with no errors in the DevTools console
- [ ] Resizing the window keeps the 16:9 picture letterboxed and undistorted
- [ ] Dragging moves the plane smoothly, 90 px above the pointer, inside its bounds
- [ ] Releasing leaves the plane in place; it keeps firing every 0.3 s
- [ ] A bullet kills a mosquito: +10 score, both disappear
- [ ] A mosquito touching the plane costs one life and disappears
- [ ] The third hit shows GAME OVER with the correct score and best
- [ ] Clicking or tapping restarts with 3 lives, score 0, nothing left on screen
- [ ] The high score survives a page reload and a browser restart
- [ ] Spawn rate and speed visibly increase over the first minute
- [ ] Switching tabs and coming back does not cause a jump or a burst of spawns
- [ ] Touch emulation: dragging does not scroll or zoom the page

**Testing aids to build in:** an optional `?seed=123` URL parameter for repeatable spawns, and a `?debug` parameter that draws hit circles and an FPS counter.

---

## 8. Decisions

### Open

| ID | Question | Options | Recommendation |
|---|---|---|---|
| D1 | Which approach? | A native JS / B Godot export / C framework | **A** (section 3) |
| D2 | Plain JavaScript or TypeScript? | Plain JS ES modules, no build step, JSDoc comments for type hints · TypeScript + Vite (needs Node) | **Plain JS** for now. Nothing to install, matches the small scope. Revisit if the code grows past ~1,500 lines |
| D3 | How do we test in Chrome? *(decided 2026-12-17: installed Chrome)* | Install Chrome (`winget install Google.Chrome`) · use Edge only and accept the risk | **Install Chrome.** Done |
| D4 | Copy the known Godot bugs, or fix them in the port? | Exact copy first, fix later · fix during the port | **Fix during the port** (issues 1–4 in `docs/08`). Note any differences from Godot here |
| D5 | Keep both versions' tuning values in sync? | By hand · a shared JSON file read by both | **By hand** for now, with a comment at the top of `config.js` pointing to the Godot files |
| D6–D12 | Phase 2 (3D) decisions | See section 10.7 | |

### Made

| Date | Decision | Why |
|---|---|---|
| 2026-12-07 | D1 = A (JS + Canvas 2D), D2 = plain JS, D4 = fix known issues, D5 = by hand | Implemented as recommended; the owner asked for the 2D port first |
| 2026-12-07 | D9 = stylised toy; D10 = staged asset route: code-built first, then downloaded models, then custom models | Developer's choice. Keeps the game playable and install-free at every stage, and spends modeling effort only where needed |
| 2026-12-06 | The browser version lives in `web/`; the Godot project stays where it is | Project requirement |
| 2026-12-06 | Targets are Edge and Chrome only | Project requirement |

---

## 9. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Game rules drift between the Godot and JS versions | Two games that feel different | One `config.js` mirroring the constants; parity check at M3; note changes in the decision log |
| Only Edge was tested, Chrome differs | Bug in a required browser | D3: install Chrome before M3 |
| Big `delta` after the tab is hidden | Mosquitoes jump or burst | Cap `delta`; pause on `visibilitychange` |
| Blurry canvas on high-DPI screens | Looks bad | Scale the backing store by `devicePixelRatio` |
| `localStorage` blocked (strict privacy mode) | High score not saved | try/catch; the game still runs |
| Python 3.8.5 is past end of life | Only used as a static server, so low risk | Update if it causes trouble; any static server works |
| Phase 2 (3D) risks | | See section 10.8 |

## 10. Phase 2: 3D visuals (draft)

> Starts after M3 (gameplay parity) at the earliest. Nothing here changes the rules, the numbers in `config.js`, or the hit circles.

### 10.1 Goal

Replace the flat shapes with detailed, lit 3D models, rendered in real time in Edge and Chrome:

- **Plane:** a toy airplane with a modeled fuselage, wings, tail, cockpit glass, a spinning propeller, small details (wheels, decals, panel lines) and a gentle bank and pitch as it moves.
- **House:** the cutaway room becomes a real 3D room seen from the side: floor boards, skirting, wallpaper, a window with a frame and a sky or garden outside, a framed picture, and a few props (a shelf, a lamp, a plant, a rug) for depth. Optionally a wider establishing shot of the house exterior on the title screen.
- **Mosquitoes:** modeled body, legs and see-through wings that flap, so they still read clearly at small size.
- **Effects:** soft shadows, a small hit burst when a mosquito dies, a glow or tracer on bullets, and a camera shake when the plane is hit.

**Gameplay stays 2D.** Everything still moves on one flat plane in the 1280×720 logical space. 3D is only how it looks (often called "2.5D"). This keeps the controls, the collision maths and the Godot parity intact.

### 10.2 Technology options

| | **Three.js** (**recommended**) | Babylon.js | Godot 3D, exported to Web | Raw WebGL2 / WebGPU |
|---|---|---|---|---|
| Size | ~170 KB gzipped (core + GLTF loader) | ~1 MB+ | Tens of MB of WASM | Smallest, but we write everything |
| Fits "no build step" (D2) | Yes: an ES module build plus an import map | Yes (UMD/ES build) | No (Godot editor + templates) | Yes |
| glTF models, PBR lighting, shadows | Yes, built in | Yes, built in | Yes | Write it ourselves |
| Learning curve | Low, very large community | Medium | Low if we already know Godot, but D1 chose a JS port | High |
| Reuses the phase 1 JS game logic | Yes | Yes | No | Yes |

**Recommendation: Three.js** with `WebGLRenderer` (WebGL2 works in every current Edge and Chrome). Vendor one pinned copy into `web/vendor/three/` so the game works offline and does not depend on a CDN. Three's `WebGPURenderer` can come later if we need it.

### 10.3 How the 3D view maps onto the game

| Topic | Plan |
|---|---|
| Coordinates | One world unit = one logical pixel, on the plane z = 0. A mosquito at logical (640, 300) sits at world (640, −300, 0) (y flipped). No game code changes |
| Camera | A **perspective camera with a narrow field of view** (about 20–25°), far back, aimed at the middle of the play area, so the play plane fills exactly 1280×720 on screen. This gives real depth to the room while edges barely distort. An orthographic camera is the fallback (D8) |
| Pointer input | Unchanged: the canvas still maps to 1280×720 logical space, and because the play plane exactly fills the view, no raycasting is needed |
| Depth layers | Room behind the play plane (z < 0), entities on z = 0, optional foreground props (a curtain edge, a lampshade) at z > 0 that never cover the HUD area |
| Hit boxes | Same circles (plane 28, bullet 7, mosquito 20). Models are scaled to look the size of their circle; `?debug` draws the circles over the 3D view |
| HUD | Stays 2D: either a 2D canvas on top of the WebGL canvas, or HTML text. Crisper and cheaper than 3D text |
| Renderer interface | `render2d.js` and `render3d/index.js` both expose `init(canvas)`, `resize(w, h, dpr)`, `draw(gameState, dt)`, `dispose()`. `?renderer=2d` keeps the flat version available as a fallback and for low-end devices |
| Fallback | If WebGL2 is not available, or the models fail to load, start the 2D renderer and log why |

Planned files:

```
web/
├── vendor/three/          pinned Three.js build (+ GLTFLoader, DRACOLoader or meshopt decoder)
├── assets/
│   ├── models/            plane.glb, mosquito.glb, room.glb (+ house_exterior.glb, optional)
│   ├── textures/          only if not embedded in the .glb files
│   ├── src/               source files: .blend or other project files (not served)
│   └── CREDITS.md         author and license of every third-party asset
└── src/render3d/
    ├── index.js           the renderer interface above
    ├── scene.js           camera, lights, shadows, resize
    ├── loader.js          loading screen + GLTF loading, progress, errors
    ├── plane3d.js         plane model, propeller spin, bank/pitch from velocity
    ├── mosquito3d.js      instanced mosquitoes, wing flap, death burst
    ├── bullets3d.js       instanced bullets + tracer
    └── room3d.js          room model, window sky, baked lighting
```

### 10.4 Where the models come from

| Option | Look | Cost and effort | Notes |
|---|---|---|---|
| **a. Custom models made in Blender** *(**stage 3**, only if b and d are not detailed enough)* | Unique, matches the game exactly | Needs Blender (free; **not installed**, see 10.5) and modeling time, roughly 1–3 days per hero model for a low-poly stylised look | We own them outright. Export as glTF binary (`.glb`) |
| **b. CC0 / permissive asset packs** (e.g. Kenney, Quaternius, Poly Pizza) (**stage 2**) | Good, but styles can clash between packs | Free and fast | Check each license; record it in `assets/CREDITS.md`; pick one pack style for consistency |
| c. Bought assets (e.g. Sketchfab, CGTrader, Fab) | Can be very detailed | Paid per model; licenses vary | Check that the license allows web games and redistribution inside a public repo |
| **d. Built in code from Three.js primitives** (**stage 1**) | Clean, simple, "toy" look | No tools, no files, no installs | Matches the current "everything in code" rule but is limited in detail. Used for the placeholder pass (M7) and can stay for any model that looks good enough |
| e. AI-generated 3D models | Varies, usually needs clean-up | Fast first drafts | Check license terms; often needs clean-up (a mesh and texture editor such as Blender) before use |

**Decided route (2026-12-07): three stages, in this order.** Each stage ships a playable game; a later stage replaces a model only if it is a clear improvement.

| Stage | Source | Used for | Moves on when |
|---|---|---|---|
| **1. Code-built** | Three.js primitives and extrusions (option d). No downloads, no new tools | Plane, mosquito and house, with as much detail as code can give: more parts, bevels, panel lines, canvas-drawn textures, props such as shelf, lamp, plant and rug | The model looks good enough for a model of its kind, or the next detail would cost more than a downloaded model would |
| **2. Downloaded models** | CC0 / permissively licensed `.glb` packs (option b), one pack style per model family | Models that stage 1 cannot make look good (typically the house props and the plane) | A downloaded model fits the style (D9) and budgets, or none exists |
| **3. Custom models** | Blender (option a) | Anything still missing or clashing with the style | Done |

Rules for the staged route:
- Every stage uses the same loader and the same model contract (one root node, origin at the hit-circle center, +x forward), so swapping a model changes no game code. Stage 1 code-built models sit behind the same `createPlane()` / `createMosquito()` / `createRoom()` functions that load a `.glb` later.
- **Before any download (stage 2):** state filename, source, size and license and get the developer's OK; record the asset in `assets/CREDITS.md`. Install Blender (stage 3) only after the developer agrees, since it installs software.
- Only original or properly licensed assets; nothing copied from existing games.

**Art direction to agree before modeling (D9):** a stylised "toy" look (smooth shapes, soft colors, a little bevel, gentle baked lighting) suits the toy airplane and stays readable on a phone-sized screen. Keep the current palette as the starting point (plane red `#d94b4b`, walls `#e8d9b5`, floor `#8b5a2b`, window sky `#9fd3f0`, see `docs/06-assets-and-rendering.md`).

**Budgets per model** (keep the game fast to load and smooth on laptops):

| Asset | Triangles | Textures | File size (compressed) |
|---|---|---|---|
| Plane | ≤ 15k | 1 × 1024² (base color + ORM), or vertex colors | ≤ 400 KB |
| Mosquito | ≤ 3k (drawn instanced, up to ~40 on screen) | 512² or vertex colors | ≤ 100 KB |
| Room (with props) | ≤ 60k | ≤ 4 × 2048², lighting baked into the textures | ≤ 3 MB |
| **Whole game download** | | | **≤ 5 MB**, first frame in under 3 s on a normal connection |

**Asset pipeline:** model source (a downloaded `.glb`, or Blender if we make our own) → glTF 2.0 binary (`.glb`) → compress meshes (Draco or meshopt) and textures (KTX2/Basis, or WebP) with `gltf-transform` → `web/assets/models/`. Keep any source files (`.blend` etc.) in `web/assets/src/` (large files may need Git LFS, D11). Naming rule: one root node per model, origin at the hit-circle center, +x is "forward", real-world-ish scale converted on import.

### 10.5 Extra tools needed (checked 2026-12-07)

| Tool | Status | Needed for |
|---|---|---|
| Three.js | not downloaded | Rendering. Vendored copy, no install |
| Blender (4.x or newer, free) | **not installed** (not on PATH, not in Program Files). **Optional**: not needed for the default path in 10.4 | Only for custom models or editing downloaded ones. `winget install BlenderFoundation.Blender`; needs the developer's OK |
| Node.js LTS | not installed (same as section 2) | `gltf-transform` CLI for compression. Optional: skip it at first and use the `.glb` files uncompressed |
| Git LFS | not checked | Only if `.blend` / texture sources get large (D11) |

### 10.6 Milestones

| # | Milestone | Done when | Status |
|---|---|---|---|
| M7 | 3D groundwork | Three.js vendored; `render3d/` draws the game with **primitive placeholder shapes**; `?renderer=2d` still works; play area and input line up exactly with 2D; `?debug` hit circles drawn over the 3D view | ☑ 2026-12-07 |
| M8 | Art direction and asset route | **Done in the plan:** D9 and D10 decided (stylised toy; staged route code-built → downloaded → custom, section 10.4). Left to do when building: a short mood board (screenshots of the placeholder scene plus reference images) and the shared material and color palette in `render3d/style.js` | ◐ |
| M9 | Detailed plane | Stage 1: detailed code-built plane (more parts, bevelled body, panel lines, decals, wheels with struts, spinning prop with blur disc), bank and pitch from velocity, within budget. Stage 2/3 only if it still falls short: swap in a `.glb` behind the same `createPlane()` | ◐ stage 1 done 2026-12-07; stage 2/3 only if wanted |
| M10 | Detailed house | Stage 1: richer code-built room (shelf, lamp, plant, rug, curtains, window view, canvas-painted textures, baked-looking lighting), optional exterior shot on the title / game-over screen. Stage 2: replace props with downloaded `.glb` models where they look better | ◐ stage 1 done 2026-12-07; exterior shot and stage 2 optional |
| M11 | Mosquitoes and effects | Detailed mosquito (code-built first, then a `.glb` if needed), drawn instanced, with wing flap; hit bursts, bullet tracers, camera shake on hit | ◐ stage 1 done 2026-12-07; downloaded or custom mosquito only if wanted |
| M12 | Performance and polish | Loading screen with progress; 60 fps on the test laptop in Edge and Chrome at 1080p; automatic drop to lower quality (no shadows, lower pixel ratio) when frames are slow; WebGL context-lost handled; total download within budget | ☑ 2026-12-07 (Chrome and 1080p checks still open) |

**Extra test checklist for phase 2:**

- [ ] The 3D and 2D renderers show the plane, mosquitoes and bullets in the same places (compare with `?seed=` and `?debug`)
- [ ] The plane sits 90 px above the finger, exactly as in 2D
- [ ] The loading screen shows progress; a missing model falls back to 2D with a console message
- [ ] Steady 60 fps with 30+ mosquitoes on screen (DevTools → Performance)
- [ ] No GPU memory growth over a 10-minute session and several restarts (DevTools → Memory)
- [ ] Resizing and switching fullscreen keep the play area aligned with the pointer
- [ ] Looks right on a high-DPI screen without dropping below 60 fps

### 10.7 Decisions (phase 2)

| ID | Question | Options | Recommendation |
|---|---|---|---|
| D6 | Which 3D library? *(decided: Three.js)* | Three.js · Babylon.js · Godot 3D web export · raw WebGL | **Three.js** (10.2) |
| D7 | How is Three.js delivered? *(decided: vendored, v0.187.0)* | Vendored pinned copy in `web/vendor/` · CDN (e.g. jsDelivr) with import map · npm + bundler | **Vendored copy**: works offline, no build step, no third-party request at load |
| D8 | Camera *(decided: perspective, 22° FOV; aligns exactly with the 2D hit circles)* | Narrow-FOV perspective · orthographic | **Perspective, ~22° FOV**: depth in the room with little distortion. Orthographic if alignment proves fiddly |
| D9 | Art style *(decided 2026-12-07: stylised toy)* | Stylised toy / low-poly · realistic PBR | **Stylised toy**: readable at small size, cheaper to make and to render |
| D10 | Asset sources *(decided 2026-12-07: staged route)* | Code primitives · CC0 packs · bought · custom Blender · AI-generated | **Stage 1 code-built → stage 2 downloaded CC0 `.glb` models → stage 3 custom Blender models** (10.4). Each stage only if the previous one is not good enough |
| D11 | Where do large source files live? | In git · Git LFS · outside the repo | **In git** while files stay under ~10 MB each; move to LFS if they grow |
| D12 | Does the Godot version get 3D too? | Yes · no, 3D is browser-only | **Browser only** for now (the request is for the web version); note the visual difference between versions here |

### 10.8 Risks (phase 2)

| Risk | Impact | Mitigation |
|---|---|---|
| 3D view does not line up with the 2D hit circles | Hits feel unfair | One unit = one logical pixel; fixed camera fit; `?debug` overlay; models scaled to their circle |
| Busy, detailed room hides the small mosquitoes | Harder to play | Keep the room muted and slightly out of focus (depth of field or desaturation); give mosquitoes a light rim or outline |
| Download size and load time grow | Players leave before it starts | Budgets in 10.4; mesh and texture compression; loading screen; start with the 2D renderer if loading is slow (optional) |
| Low-end laptops and phones drop frames | Choppy play | Instancing; baked lighting instead of many live lights; one shadow-casting light; adaptive quality; `?renderer=2d` |
| Asset licenses | Legal problems on hosting | Only CC0, own, or clearly licensed assets; every one listed in `assets/CREDITS.md` |
| Modeling takes longer than planned | Phase 2 slips | Placeholders first (M7) so the game always works; plane before room before effects |
| WebGL context lost (driver reset, GPU switch) | Black screen | Listen for `webglcontextlost` / `restored`; reload resources or fall back to 2D |

---

## 11. Change log

| Date | Change |
|---|---|
| 2026-12-06 | First draft: environment snapshot, options, milestones, test plan |
| 2026-12-07 | Added phase 2 plan (section 10): detailed 3D plane, mosquitoes and house with Three.js. Added the "keep logic and drawing apart" rule to section 4 so the 3D work does not need a rewrite |
| 2026-12-07 | Implemented M7: Three.js 0.187.0 vendored in `web/vendor/three/`; `web/src/render3d/` draws the room, plane, mosquitoes and bullets from primitives; HUD and `?debug` circles stay on a 2D overlay canvas; `?renderer=2d` and automatic fallback keep the flat version. Mosquitoes use one Group each, not yet instanced (planned for M11) |
| 2026-12-17 | Missile balance. Measured with a simple aiming bot over 20 seeded games of up to 120 s (fast-forwarded, no rendering): with the streak rule missiles hit 78% of the time and gave about half of all kills. Tuned to blast radius 90 to 70, turn rate 4.2 to 3.0, top speed 760 to 640, and a new lock-on range of 420 px (`MISSILE.lockRange`; a missile fired with nothing in range flies straight): 69% hit rate, about 7.6 kills per missile phase, 46% of kills from missiles, so the gun still matters. The bot is not a human player, so treat these as a starting point |
| 2026-12-17 | Two changes. (1) **Missiles are a streak reward, not a timer.** The gun is the normal weapon; 5 kills in a row (`STREAK.kills`; a mosquito that hits the plane or leaves by the left edge resets the run, and kills made with missiles don't count) switch the plane to missiles for 8 s (`STREAK.missileTime`), one launch per 0.6 s, then back to the gun with the run at 0. HUD: five pips under the score while on the gun, a draining bar with seconds while on missiles. `PLAYER.missileInterval/missileFirst` removed. (2) **Adaptive view.** The view stays 720 tall and its width follows the window shape, clamped to `VIEW_W` 1100..1680 (`SCREEN.w` is now set by `main.js` on resize, no longer constant); only shapes outside that range get bars. The room art is designed for 1280 and stays centred: the 3D box stretches sideways to the view edges (`room.userData.setViewWidth`), the 2D room translates its furniture, spawn and despawn positions follow `SCREEN.w`. `MOSQUITO.spawnX` and the `despawnX` values became margins. Both are web-only differences from Godot |
| 2026-12-17 | Bug fix: the game froze a few seconds in, when the first missile launched. A browser holding old cached scripts next to new ones threw an error in the frame loop, and the loop never ran again. Fixes: (1) `frame()` in `main.js` schedules the next frame first and catches errors, and after 3 failing frames in a row it switches to the 2D renderer; (2) `index.html` builds the import map with a version on every module URL (changes on every load on localhost, a fixed `BUILD` value elsewhere, so bump `BUILD` when publishing a change); (3) the 3D renderer now ignores event kinds it doesn't know |
| 2026-12-17 | Mosquitoes drawn at half size (3D `MODEL_SCALE` 1.2 to 0.6, 2D scale 0.5). Their hit circle went from 20 to 12 px, not 10, so that bullets and missiles still hit fairly; this is another web-only difference from Godot. Smaller targets make the game harder, so tune `MOSQUITO.radius` if needed |
| 2026-12-17 | Gameplay refinements, web only: (1) mosquito model redone to look like a mosquito (slim humped thorax, small head with large eyes, long proboscis, feathery antennae, seven-segment banded abdomen, long three-part legs, narrow veined wings held back that beat fast; nose follows the flight path), drawn 20% larger; the 2D fallback mosquito was slimmed to match. (2) New flight paths that unlock over time: zigzag at 15 s, loop at 30 s, dart at 45 s, seeker at 60 s, each more likely the longer it has been available (`PATHS`, `PATH_PARAMS`); `wobble` stays the original path. (3) Homing missiles every 1.5 s alongside the gun, with a blast radius of 90 px that kills every mosquito inside (+10 each), a reload bar in the HUD, missiles hanging under the 3D plane's wings, smoke trails, fireball bursts, shockwave rings and a small camera shake. **These additions are not in the Godot version**, so D5 (tuning values kept in step by hand) now applies only to the original numbers. Added `web/serve.py`, a local server with caching off. Bot run of 90 s: all paths appear, no NaN, 58 of 60 missiles hit, so missile strength may need tuning |
| 2026-12-17 | M4 fullscreen button: `src/fullscreen.js`, a button in the bottom-right corner and the `F` key; hidden if the Fullscreen API is missing; asks for landscape on phones where supported. Verified in the preview pane that clicks and `F` run the toggle, that a refusal (the pane blocks fullscreen) is handled with no errors, and that the button switches its icon and label when fullscreen state changes. The real fullscreen switch itself has not been tried in Edge or Chrome yet |
| 2026-12-17 | Installed Chrome 159.0.8154.108 (D3). Headless Chrome smoke run of the game, 3D and `?renderer=2d`: page loads, 3D renders (2 canvases) or 2D (1), score rises, game over appears, best score saved to `localStorage`, click restarts with 3 lives and no mosquitoes, no console errors. Not covered: real mouse or touch input, resizing, 1080p and high-DPI windows, a real GPU (the run used the software renderer) |
| 2026-12-07 | Implemented M1–M4 in `web/` (2D, plain JS). Entities freeze after game over; bullets are single-use. Fullscreen button (done later, 2026-12-17), Chrome test (done 2026-12-17) and M5+ not done |
| 2026-12-07 | Blender made optional in section 10 (default path is code primitives, then CC0 `.glb` packs) |
| 2026-12-07 | M12: loading screen with progress bar (renderer built in steps; shaders pre-compiled); automatic quality (0 full, 1 no shadows, 2 also pixel ratio 1) that drops one step after two 2 s windows under 45 fps, `?quality=N` to lock it; WebGL context loss pauses 3D and recovers on restore, falling back to 2D if not restored within 3 s; `?debug` shows draw calls and triangles. Measured in the Edge preview pane: 60 fps with 36 mosquitoes at quality 0, 128 draw calls, ~85k triangles, 2.2 MB of scripts, geometry and texture counts unchanged over 10 restarts. Not measured: real 1080p display, Chrome, a slow GPU |
| 2026-12-07 | M11 stage 1: `mosquito3d.js` rebuilt as an instanced detailed mosquito (thorax, striped abdomen, head, red eyes, proboscis, antennae, six two-segment legs, two flapping wings; static parts merged, 5 draw calls for all mosquitoes). New `effects3d.js`: particle bursts on kill and on plane hit, camera shake on hit. `bullets3d.js`: glowing tracer behind each bullet. `Game` now records `events` (`kill` / `hit`) that renderers read and `main.js` clears each frame; the game rules are unchanged |
| 2026-12-07 | M10 stage 1: `room3d.js` rebuilt with painted textures (wallpaper stripes, wood grain, window view with sun, clouds, hills and tree, rug), curtains with rod, framed picture, wall shelf with books and vase, floor lamp with glow, potted plant, rug, sofa cushions, and a corner/floor shading overlay standing in for baked lighting. Exterior shot of the house not built (optional). Also fixed a bug since M1: a slightly negative first-frame delta made the plane position NaN (clamped in `main.js`, `game.js`, `entities.js`) |
| 2026-12-07 | M9 stage 1: `plane3d.js` rebuilt as a detailed toy biplane (lathe fuselage with stripes and metal cowl, two extruded wings with struts and roundels, tail, open cockpit with pilot, helmet, goggles and fluttering scarf, landing gear, twisted propeller with blur disc, bank/pitch and idle bob). Added `render3d/style.js` (shared palette and cached materials). No download or install |
| 2026-12-07 | Decided D9 and D10: staged asset route (code-built → downloaded → custom), written into 10.4, M8–M11 and the decision tables |
| 2026-12-13 | Added a project `README.md` (description, how to play, screenshots in `docs/images/`). No code change. Status table brought up to date: M7 marked done |
