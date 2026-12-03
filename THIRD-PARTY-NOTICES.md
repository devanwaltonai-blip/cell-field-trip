# Third-party notices

Cell Field Trip is built on other people's work. This page lists what ships inside the downloads, and where each piece comes from.

## Inside the app

| What | Version | License | Where it comes from |
|---|---|---|---|
| Electron (with Chromium and Node.js) | 45.4.1 | MIT; Chromium and its parts under BSD-style and other licenses | https://github.com/electron/electron |
| three.js | 0.180.0 | MIT | https://github.com/mrdoob/three.js |
| TensorFlow.js | 4.22.0 | Apache-2.0 | https://github.com/tensorflow/tfjs |
| MobileNet V2 image backbone | alpha 0.50, 224 × 224 | Apache-2.0, as published with Teachable Machine | Google's Teachable Machine model storage; see [PROVENANCE.md](src/public/model/PROVENANCE.md) |
| Atkinson Hyperlegible Next (font) | | SIL Open Font License 1.1 | https://github.com/googlefonts/atkinson-hyperlegible-next |
| Pixelify Sans (font) | | SIL Open Font License 1.1 | https://github.com/eifetx/Pixelify-Sans |

Electron's own license, and the full list of licenses for Chromium, are in every download as `LICENSE.electron.txt` and `LICENSES.chromium.html`. The two font licenses are in `src/public/fonts`, and travel with the app.

## Used to build it, but not shipped

esbuild (MIT), electron-builder (MIT) and TypeScript (Apache-2.0). See `package.json` for exact versions.

## The website and video

- The overview video and the short clips on the website were filmed in the real game by the scripts in `video/`, and cut with [Remotion](https://www.remotion.dev). Remotion has its own license: free for individuals and for companies of up to three people. No part of it is in the game.
- The voices in the video are computer-generated, made with ElevenLabs.
- The website uses the game's own two fonts and loads nothing from anywhere else.

## Names

Cell Field Trip is not affiliated with Google. Teachable Machine is a Google project; Pip learns in a similar way. Next Generation Science Standards is a registered trademark of WestEd. Neither WestEd nor the lead states and partners that developed the Next Generation Science Standards were involved in the production of this product, and do not endorse it.
