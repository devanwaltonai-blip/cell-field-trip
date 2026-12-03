# Cell Field Trip

**A field trip you need a shrink ray for.**

Students ride a tiny submarine through a living animal cell, photograph its organelles, and then use those photos to teach a robot named Pip to tell the parts of a cell apart. Pip really learns: it trains a small neural network on the student's own pictures, on the student's own computer, and then sits a test on pictures it has never seen. Good photos and careful labels make a smart robot. Blurry photos and wrong labels do not.

It is a free desktop app for Windows and Mac. It runs offline, has no accounts, and sends nothing anywhere.

**[Website and downloads](https://devanwaltonai-blip.github.io/cell-field-trip/)** · [Latest release](https://github.com/devanwaltonai-blip/cell-field-trip/releases/latest)

[![Cell Field Trip: the submarine inside the cell, in front of a mitochondrion](docs/media/how-to-play-poster.jpg)](docs/media/how-to-play.mp4)

**[▶ Watch the two-minute overview](docs/media/how-to-play.mp4)** · [How to play](docs/HOW_TO_PLAY.md) · [Install it](docs/INSTALL.md) · [Teacher's guide (NGSS)](docs/TEACHER_GUIDE.md)

## What students do

| | |
|---|---|
| ![Lining up a photo of a mitochondrion](docs/media/ride-photo.jpg) | **1 · Explore and photograph.** The submarine follows a fixed route through the cell, past all eight organelles on the mission list. Students look around with the mouse, zoom, and take pictures. There are only 24 shots of film, and big, centered, complete pictures score the most. |
| ![Tossing sugar to a mitochondrion](docs/media/ride-sugar.jpg) | **2 · Poke the cell and watch it answer.** Toss sugar and a mitochondrion burns it for energy. Send a sonar ping and the nucleus sends out instructions. Each reaction shows what that part of the cell is for, and a photo of a part while it is busy earns a bonus. |
| ![Labelling photos for Pip](docs/media/lab-sort.jpg) | **3 · Teach Pip.** Back in the lab, students name each photo and feed it to Pip. Pip trains on them (a real neural network, about 40 practice rounds), with a live chart of how it is doing. |
| ![Pip's report card](docs/media/lab-report.jpg) | **4 · Test Pip.** Pip is shown 16 new pictures, two of each organelle. The report card says what it got right, where it slipped, and why: photos that were too small, a part it never saw, or a label that was wrong. |

One game takes about eight to ten minutes: three for the trip and the rest in the lab.

## Get the game

Download it from the **[website](https://devanwaltonai-blip.github.io/cell-field-trip/#download)**, or straight from the [latest release](https://github.com/devanwaltonai-blip/cell-field-trip/releases/latest):

| Computer | File |
|---|---|
| Windows 10 or 11 | `CellFieldTrip-Windows.zip`: unzip it and open **Cell Field Trip** |
| Mac with an Apple chip (M1 or newer), macOS 13 or newer | `CellFieldTrip-Mac-AppleChip.dmg` |
| Mac with an Intel chip, macOS 13 or newer | `CellFieldTrip-Mac-Intel.dmg` |

The game was built and played on Windows 11. The Mac downloads are checked on GitHub's Macs before they are published: the Apple-chip one plays one whole game there, and the Intel one is only checked to open, because GitHub's Intel Macs cannot draw 3D graphics. No person has tried either on a real Mac yet. The [installation guide](docs/INSTALL.md) has the steps, what Windows and macOS ask the first time, and what to check on school computers.

## Run it from the source

You need [Node.js](https://nodejs.org) 22.12 or newer.

```
git clone https://github.com/devanwaltonai-blip/cell-field-trip.git
cd cell-field-trip
npm install
npm start
```


## For teachers

The [teacher's guide](docs/TEACHER_GUIDE.md) shows where the game fits in a middle school life science unit on cells. It covers:

- the NGSS performance expectation it supports (MS-LS1-2: a model of the cell and how its parts contribute to its function), and honestly, what it does not cover
- a two-lesson plan, with a third optional lesson on how machines learn from data
- three short experiments students can run on Pip (careless photos, wrong labels, a missing organelle)
- discussion questions, a field-notes sheet, an exit ticket and a scoring guide
- where the game's cell is not like a real cell, so students can critique the model

## What is in the cell

Eight organelles are on the mission list, and Pip is tested on them: the nucleus, mitochondria, rough ER, smooth ER, the Golgi apparatus, lysosomes, centrioles and vacuoles. Three more can be found for bonus points: ribosomes, a motor protein walking along the cell skeleton, and the cell membrane itself, which the submarine enters through a channel protein.

Along the route the cell puts on a show: mitochondria trade sparks, a convoy of vesicles crosses overhead, a lysosome chases down a scrap, the nucleus answers a signal from outside, a mitochondrion splits in two, and a calcium wave switches everything on at once.

## How Pip learns

Pip works the way [Teachable Machine](https://teachablemachine.withgoogle.com/) does. A vision model that is already good at seeing (MobileNet V2, included in the app) turns each photo into a list of numbers, and a small network is trained on top of those, from the student's labeled photos. Nothing about cells is built in: with no photos, Pip can only guess. That makes the lab a fair experiment. In scripted test games, three careful photos of every organelle got Pip 16 out of 16; one small, off-center photo of each with a third of them mislabeled got 4 out of 16; and photographing only half the organelles got 7 out of 16.

## For developers

```
npm start            # build the page and open the app
npm run dev          # the same, unminified, with source maps (F12 opens the tools)
npm run typecheck    # check the TypeScript
npm run dist         # package the download for this kind of computer, into release/
npm run smoke        # start the packaged app and play one whole game in it
npm run portable     # make a double-click folder in dist/ without packaging tools
npm run icon         # draw the app icons again
```

Pushing a tag such as `v1.0.1` (matching the version in `package.json`) builds the Windows and Mac downloads on GitHub's computers, plays a game in each, and publishes them as a release ([the workflow](.github/workflows/build.yml)).

The game is a web page (TypeScript, three.js and TensorFlow.js, bundled by esbuild from `src/web` into `web/`) shown in an Electron window by `main.cjs`. The page is served from the computer itself and its content security policy allows no outside connections.

| Folder | What is in it |
|---|---|
| `src/web/engine` | Voxel models and meshing, the renderer and its post-processing, sound |
| `src/web/cell` | The cell: the organelles and what is said about them (`catalog.ts`), the route, the set pieces, Pip |
| `src/web/game` | The title, the trip, the camera and scoring, the lab, the machine learning |
| `src/public` | The page shell, the fonts and the vision model |
| `scripts/drive` | Scripted play-throughs used for testing: `npx electron . --drive scripts/drive/play.cjs` |
| `video` | How the overview video is made: gameplay filmed from the real game, cut with Remotion (see [video/README.md](video/README.md)) |
| `docs` | The guides, and the [website](https://devanwaltonai-blip.github.io/cell-field-trip/) (`docs/index.html`, served by GitHub Pages) |

## Credits

- Vision model: MobileNet V2 from Google's Teachable Machine model storage, unchanged ([details](src/public/model/PROVENANCE.md)).
- Fonts: [Atkinson Hyperlegible Next](https://github.com/googlefonts/atkinson-hyperlegible-next) and [Pixelify Sans](https://github.com/eifetx/Pixelify-Sans), both under the SIL Open Font License (the license texts are in `src/public/fonts`).
- Built with [three.js](https://threejs.org), [TensorFlow.js](https://www.tensorflow.org/js), [Electron](https://www.electronjs.org) and [esbuild](https://esbuild.github.io).
- The video is cut with [Remotion](https://www.remotion.dev) and narrated with computer-generated voices from [ElevenLabs](https://elevenlabs.io).
- Versions and licenses of everything inside the downloads are in the [third-party notices](THIRD-PARTY-NOTICES.md).

Next Generation Science Standards is a registered trademark of WestEd. Neither WestEd nor the lead states and partners that developed the Next Generation Science Standards were involved in the production of this product, and do not endorse it.
