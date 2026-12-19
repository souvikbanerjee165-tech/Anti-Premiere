# Anti-premiere

**Anti-premiere (v2)** is a local, agentic Remotion video engine and studio built for creating high-retention Bengali (as well as Hindi & English) Shorts, Reels, long faceless documentary explainers (Nitish Rajput / Dhruv Rathee style), and Paint / Stick-Figure visual essays (AXXOR style) on your own PC.

Gemini only reads your media/PDFs, optionally auto-tags uploads, and plans scripts + structured JSON timelines — **zero Gemini API quota is used for image or video generation**. **100% of frame rendering, local background removal, 2.5D collage animation, procedural stick-figure animation, SFX mixing, and GPU-accelerated H.264 MP4 encoding runs locally via Remotion and FFmpeg on your machine.**

---

## Quick Start & Commands

1. Launch [`start-anti-premiere.bat`](file:///h:/Whataspp%20Automation/anti-premiere/start-anti-premiere.bat) (or run `npm.cmd start` inside `h:\Whataspp Automation\anti-premiere`) and open **http://localhost:4321**.
2. Click **Add Gemini API Key** (top-right Settings) and select `gemini-3.8-flash` or `gemini-4-hydrogen` (automatic retry + model failover handles transient `503` spikes).
3. *(Optional)* Click **Characters & Vault** in the header to upload neutral-angle character cutouts, cartoon doodle props, photos, or paper textures (stored in `H:\Anti-Premiere-Assets\`).

### NPM Scripts (Windows PowerShell: use `npm.cmd`)

| Script | Command | Purpose |
|---|---|---|
| Start studio server | `npm.cmd start` | Runs the Express API + Remotion studio backend at `http://localhost:4321` |
| Dev server (watch) | `npm.cmd run dev:server` | Runs backend with `tsx watch` |
| Dev web UI | `npm.cmd run dev:web` | Runs Vite dev server for `src/web` |
| Build web UI | `npm.cmd run build:web` | Builds production frontend assets into `dist-web/` |
| Typecheck | `npm.cmd run typecheck` | Runs `tsc --noEmit` across server, Remotion, and web code |

---

## Key Workflows

### 1. Long Documentary Mode (`16:9`, 5–15+ min Faceless Explainers)
1. Paste a public **YouTube reference link** (or select a local file/folder) and optionally upload a **Google Deep Research PDF**.
2. Switch **Workflow Mode** to **Long Doc**, pick a Visual Preset (`Kinetic Documentary` or `Paint / Stick-Figure Explainer (AXXOR Style)`), choose target duration (`5–15 min`), and optionally attach Background Music.
3. Click **Step 1: Research & Plan Documentary Chapters** to generate a chapter-by-chapter Bengali script (with PDF citations, thumbnail concepts, **Character & Visual Casting** prompts, and clean AI Studio TTS narration).
4. Upload the generated voiceover audio onto each chapter card, click **Build Ch.#N (Tool Calling)** to compose the timeline, render each chapter MP4, and click **Stitch Final Documentary MP4**.

### 2. YouTube URL → Multi-Short Series Planner (1–3 Shorts)
1. Paste any **public YouTube URL** in the **YouTube** tab — no video download required.
2. Choose **Auto (1–3 Shorts)** or an explicit count (`1`, `2`, or `3`) and click **Step 1: Compress & Plan 1–3 Shorts**.
3. Copy each Short's clean Bengali script into Google AI Studio TTS, upload the audio onto that Short card, and click **Build Short #N (Tool Calling)**.

### 3. Single-Video ("Show It First → Tool Calling")
1. Switch **Workflow Mode** to **Single**, optionally attach a reference YouTube URL / video / folder and voiceover audio, and pick your Visual Preset & Aspect Ratio.
2. Click **Step 1: Show Plan First (Director Brief)** to inspect or revise the script, beat breakdown, and casting suggestions, then click **Approve & Start Tool Calling** (or use **Skip to Direct Tool Calling**).

### 4. Paint / Stick-Figure Explainer Mode (AXXOR Style — `paint_explainer`)
Select **Visual Preset → Paint / Stick-Figure Explainer (AXXOR Style)** (or click the **"AXXOR Bengali Stick-Figure Essay"** preset chip) in Single, Series, or Long Doc mode:
- **Canvas & Aesthetic:** Clean light-gray `#d4d4d4` canvas, bold yellow black-outlined headlines, and ~7.5 fps hand-drawn "line boil" wiggle powered by `@remotion/noise`.
- **Procedural Stick-Figure Actors:** Built-in animated SVGs ([PaintPanelStage.tsx](file:///h:/Whataspp%20Automation/anti-premiere/src/remotion/components/PaintPanelStage.tsx)) supporting 7 roles (`narrator`, `scientist` with lab coat, `mom`, `baby`, `caveman`, `citizen`, `boss`), hair/accessories (`none`, `tuft`, `bun`, `spiky`, `glasses`, `hat`, `beard`), 8 automatic facial expressions (`happy`, `smug`, `shocked`, `confused`, `angry`, `sad`, `sleepy`, `curious`), 7 poses (`idle`, `explaining`, `pointing_left`, `pointing_right`, `shrugging`, `arms_up`, `sitting`), blinking, animated speaking lip-sync, and comic `speechBubble` callouts.
- **4 Layouts & Doodle Props:** `single`, `split_compare` (`roughjs` center divider with `leftTitle` | `rightTitle`), `diagram` (comic bullet checklist), and `scene_room`, paired with 13 built-in thick-outline SVG doodles (`cat_domestic`, `cat_wild`, `baby_face`, `cat_face`, `brain`, `heart`, `campfire`, `lightbulb`, `money`, `phone`, `earth`, `chart_up`, `clock`), uploaded `vault_image` doodle props, or sanitized `custom_svg` diagrams.

---

## Characters & Visual Vault (`H:\Anti-Premiere-Assets\`)

Manage your reusable local visuals without spending any API image-generation credits:
- **Upload or Drop Locally:** Click **Characters & Vault** in the studio header (or drop `.png`/`.jpg`/`.webp` files directly into `H:\Anti-Premiere-Assets\characters\`, `photos\`, or `textures\`, then click **Sync Folder**).
- **1-Click Local Background Removal:** Click **Remove BG** on any character, photo, or cartoon doodle prop to generate a transparent PNG cutout locally on CPU via `@imgly/background-removal-node` (works especially cleanly on thick-outline cartoons over `#d4d4d4` gray or white backgrounds, and adds white paper-cutout sticker borders in `CollageStage`).
- **Casting Suggestions & Intelligent Matching:** Stage 1 briefs highlight matched Vault items (`In Vault`) and provide copyable generation prompts (`+ Generate & Upload`) for missing roles/angles. You can also edit `gender`, `ageGroup`, `angle`, and `role` manually or click **Auto-Tag** to let Gemini classify uploaded characters.
- **Copyright-Safe Archival Photos:** During Stage 2 tool calling, the agent can call `fetch_wikimedia_images` to download free archival historical/documentary photos from Wikimedia Commons directly into your project.

---

## Visual Engine & 2–3 Second Retention Toolkit

| Component | File | Purpose |
|---|---|---|
| Composition & Timeline | [MainComposition.tsx](file:///h:/Whataspp%20Automation/anti-premiere/src/remotion/MainComposition.tsx) | Coordinates 11 scene kinds, scene transitions (`cut`, `fade`, `slide`, `wipe`, `light_leak`), punch zooms, and audio tracks |
| 2.5D Parallax Collage | [CollageStage.tsx](file:///h:/Whataspp%20Automation/anti-premiere/src/remotion/components/CollageStage.tsx) | Animated character cutouts, mid-scene angle swaps, white sticker borders, tilted masked-tape Evidence cards, and camera mood energy (`shocked`, `serious`, `tension`, `explaining`, `triumph`) |
| Paint / Stick-Figure Stage | [PaintPanelStage.tsx](file:///h:/Whataspp%20Automation/anti-premiere/src/remotion/components/PaintPanelStage.tsx) | AXXOR-style stick-figure actors, split panels, diagrams, and cartoon doodle props |
| Micro-Beats Overlay | [MicroBeatsOverlay.tsx](file:///h:/Whataspp%20Automation/anti-premiere/src/remotion/components/MicroBeatsOverlay.tsx) | Pattern interrupts every 2–3s: hand-drawn `roughjs` `rough_circle`, `rough_underline`, `rough_arrow`, `rough_box`, slammed `stamp` badges, `callout_pill` badges, `punch_zoom`, and per-beat SFX |
| Tactile Film Overlay | [FilmOverlay.tsx](file:///h:/Whataspp%20Automation/anti-premiere/src/remotion/components/FilmOverlay.tsx) | Editorial textures (`dark_paper`, `parchment`, `blueprint`, `corkboard`, `clean`), subtle moving film grain, drifting dust motes, vignettes, and a top 16:9 progress bar |
| Kinetic Captions | [SubtitleBar.tsx](file:///h:/Whataspp%20Automation/anti-premiere/src/remotion/components/SubtitleBar.tsx) | Word-level yellow speech highlighting across each scene tailored for Bengali/Hindi/English legibility |

Supported `scene.kind` values: `paint_panel`, `collage`, `map`, `newspaper`, `timeline`, `stat_chart`, `comparison`, `quote_card`, `title_card`, `cartoon_2d`, and `ken_burns`.

---

## RTX GPU Rendering & Practical Tips

- **GPU Acceleration ([remotionRunner.ts](file:///h:/Whataspp%20Automation/anti-premiere/src/server/remotionRunner.ts)):** Final MP4 renders run Chromium with Direct3D ANGLE (`gl: 'angle'`) and FFmpeg `h264_nvenc` (`hardwareAcceleration: 'if-possible'`, `videoBitrate: '8M'`, omitting `crf` so Remotion enables NVENC), with scaled CPU worker concurrency (up to 12) and automatic fallback to CPU `libx264` (`crf: 18`) if any driver/GL error occurs.
- **Coordinate Safety:** All `microBeats` and `paintPanel.props` coordinates use **0–100% canvas percentages**; `sanitizeRawBlueprint()` in [agentTools.ts](file:///h:/Whataspp%20Automation/anti-premiere/src/server/agentTools.ts) automatically converts stray pixel values (`>100`) to percentages and strips unsafe SVG tags before schema validation.
- **`split_compare` Layout Tip:** Place stick-figure actors on `left` or `right` (rather than `center`) in `split_compare` panels so the center `roughjs` divider line cleanly separates the two columns.
- **Background Startup:** Run `start-anti-premiere.bat` (or `npm.cmd start` in a terminal) if you want the studio server to stay running independently across chat sessions.
