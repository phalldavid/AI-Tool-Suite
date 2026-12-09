# David Render Studio for SketchUp

AI renders straight from the SketchUp view, using **your own Gemini API key** or **ComfyUI on your own PC**. No credits, no account with us, no server in between. The same interface also runs as a web app for photos, CAD exports and iPad sketches.

Plan and roadmap: see the project plan doc (architecture, tools, phases).

## What it does

| Area | What it does |
| --- | --- |
| Render | Turns the SketchUp view, a CAD export, a photo or an iPad sketch into a photoreal exterior, interior, aerial or sketch-based image. Keeps your geometry and adds Cambodian context. |
| Slor Cheam Mode | One press: reads the image and renders it, no second step. |
| Models | Through your own **Kie.ai** key (Nano Banana 2.1 and Pro, GPT Image 2.6, Seedream), your own **Gemini** key (including Nano Banana 3, `gemini-nano-banana-3`, paid keys only), or your own signed-in Gemini, ChatGPT or Flow tab (no key). ComfyUI is on hold. |
| Review before render | Pick model and resolution and see the cost before anything is spent. |
| Edit | Relight, adjust, spot edit (paint a region and describe the change), upscale (Faithful and Enhance). |
| Presets and styles | Built-in presets and picture cards for project type, lighting, surroundings and materials. Save your own and share them as JSON. |
| Sun and Camera | A 360 degree sun control and a camera view control; the exact angles go into the prompt. |
| Boards | Presentation boards with presets, A1 by default, portrait or landscape. |
| Advanced | A node canvas for working on several images at once (switched on in Developer settings). |
| History | Every result with a before and after slider and the exact prompt used. Prompt and history are also embedded in downloaded images. Kept on your device only. |
| Languages | English and Khmer, with a first-start tour. |
| Offline | Fonts and the app are saved on the device after the first visit, and the page can be installed to the home screen. Rendering still needs the internet. |

The old v1 app is kept at `/v1/` as a backup. The SketchUp plugin (`plugin/`) captures the view, a hidden-line pass and camera facts, and is installed with the KORNOR Tools pack.

## Install the SketchUp plugin

1. Download `ai_render_suite.rbz` from the latest CI run (Actions tab, artifact `ai_render_suite-rbz`), or build it yourself (below).
2. In SketchUp 2021 or newer: **Extensions > Extension Manager > Install Extension**, pick the .rbz.
3. If SketchUp refuses it as unsigned, open **Extension Manager > settings (gear)** and set the loading policy to allow unsigned extensions, then install again.
4. Open **Extensions > David Render Studio > Open panel**, go to **Settings**, paste your Kie.ai or Gemini key and press **Test**.

Renders are saved into an `AI Renders` folder next to the .skp file.

## Get a Gemini API key

Create one at [Google AI Studio](https://aistudio.google.com/apikey). A Gemini app subscription does not include API access; image generation is billed to the key's Google account. The key is stored on your computer in plain text (browser storage for the web app, `%APPDATA%\AIRenderSuite\settings.json` for the plugin), so don't save it on a shared office PC.

## ComfyUI (experimental)

1. Start ComfyUI with `--enable-cors-header`.
2. Build a workflow. Put `{{PROMPT}}` in the positive prompt text, `{{IMAGE_1}}` as the Load Image file name for the view, and `{{IMAGE_2}}` for the line pass (for example into a lineart ControlNet).
3. **Export (API)** and paste the JSON into Settings > ComfyUI.

## Develop

Requires Node 22.

```sh
npm install
npm run dev        # v1 web app at http://localhost:5173
npm run dev:app    # v2 app at http://localhost:5174/next/
npm test           # prompt, preset, graph and backend logic tests
npm run typecheck && npm run typecheck:app
npm run rbz        # builds dist/ai_render_suite.rbz
```

Layout:

- `web/src` shared interface in TypeScript, bundled into one plain script so it loads from `file://` inside SketchUp
  - `host.ts` the only place that differs between SketchUp and the browser
  - `prompt.ts` prompt templates, lighting and environment options
  - `presets.ts` built-in presets
  - `providers/` Gemini and ComfyUI backends behind one interface
- `plugin/` SketchUp extension in Ruby
  - `capture.rb` exports the view, the hidden-line pass and camera facts
  - `bridge.rb` answers requests from the panel (capture, save, settings)

The web app deploys to GitHub Pages from `main` once Pages is set to **GitHub Actions** in the repo settings.
