# The overview video

`docs/media/how-to-play.mp4` is made here. Nothing in this folder is needed to play the game.

## What is real and what is not

- **The gameplay is real.** Every frame was filmed in the game itself: the title screen, one whole trip through the cell, and the lab, where Pip really trains on the 24 photos taken during that trip and really sits the test. In the take used for the video, Pip named 16 of 16.
- **The player is a script.** [capture.cjs](capture.cjs) plays the game: it aims the camera, zooms, takes the photos, tosses the sugar, sends the ping and names the photos in the lab. No person was at the controls, so the aim is steadier than a student's will be.
- **The clock is slowed for filming.** The game is stepped one thirtieth of a second at a time and a picture is saved after each step, so the video is smooth however long each frame takes to draw. It also means the game's sound is not recorded: the video has voices only.
- **The voices are computer-generated**, with [ElevenLabs](https://elevenlabs.io). The narrator is the voice “Todd” and Pip is the voice “Kubie”, both from the ElevenLabs voice library. No actor recorded these lines.
- **The video is cut down.** A real game takes eight to ten minutes. The video shows about a minute and a half of it, out of order in places (the action shot is shown after the sonar ping, though it was taken before).
- In the training scene the status line reads “Pip is practising”. The game now spells it “practicing”.

## How it is made

1. **Film.** From the repository's top folder:

   ```
   npm run film
   ```

   This opens the game with `--film`, which gives it a 1920 × 1080 window and hands its clock to [film.page.js](film.page.js). `capture.cjs` then plays through and saves every frame as a JPEG, with `marks.json` noting the frame at which each thing happened. It takes about 35 minutes and puts about 2.5 GB of frames in the `shots` folder (which git ignores). `npm run film -- --out=<folder>` puts them somewhere else, and setting `CFT_TAKES=title` (or `ride`, `lab`) films only some of the takes.

2. **Encode.** In this folder:

   ```
   npm install
   node encode.mjs ../shots
   ```

   This turns the frames into `public/clips/title.mp4`, `ride.mp4` and `lab.mp4`, and writes `src/marks.json`. The clips are about 550 MB together, so they are not kept in the repository.

3. **Cut.** [src/timeline.ts](src/timeline.ts) is the edit: which stretch of which clip is on screen when, where each spoken line falls, and what the side panel points out. [src/HowToPlay.tsx](src/HowToPlay.tsx) draws it with [Remotion](https://www.remotion.dev).

   ```
   npm run studio     # look at it and scrub through it
   npm run render     # write ../docs/media/how-to-play.mp4
   npm run poster     # write ../docs/media/how-to-play-poster.jpg
   ```

4. **Clips for the website.** The six short looping clips on the [website](https://devanwaltonai-blip.github.io/cell-field-trip/) (`docs/media/loop-*.mp4`) are stretches of the same `ride.mp4` and `lab.mp4`, scaled to 960 × 540 with no sound. For example, the first one is frames 440 to 660 of the trip:

   ```
   node node_modules/@remotion/cli/remotion-cli.js ffmpeg -ss 14.667 -i public/clips/ride.mp4 -frames:v 220 -vf scale=960:540 -an -c:v libx264 -crf 31 -movflags +faststart ../docs/media/loop-photo.mp4
   ```

The trip is not the same twice (the scripted player reacts to where things are), so after filming again, the frame numbers in `src/timeline.ts` need checking against the new `src/marks.json`.

## The narration

`public/audio/narrator.mp3` and `public/audio/pip.mp3` are one recording per voice; each line of `timeline.ts` plays its own stretch. The script:

> **Narrator:** What if your next field trip needed a shrink ray? Welcome to Cell Field Trip!
>
> **Pip:** Hi! I'm Pip. I'm a robot, and I want to learn the parts of a cell. The trouble is... I've never seen one! Will you take the pictures, and teach me?
>
> **Narrator:** You ride a tiny submarine through a living animal cell. It steers itself along a set route, so your job is the camera.
>
> Move the mouse to look around. Put the square on an organelle, scroll to zoom in until it fills the frame, and click! Big, centered, and whole: that's what scores. But you only get 24 shots of film, so make each one count.
>
> The cell reacts to you, too. Press F to toss some sugar, and watch a mitochondrion burn it for energy. Press R for a sonar ping, and see who answers. Catch a part while it's busy, and that's an action shot. Bonus points!
>
> And keep your eyes open. A lysosome on the hunt! A mitochondrion splitting in two: hold S for slow motion. A current that sweeps you away, and a calcium wave that lights up the whole cell.
>
> Then it's back to the lab, where you become the teacher. Tell Pip what each photo shows. Careful: a wrong label teaches the wrong thing.
>
> Now Pip trains a real neural network on your pictures, right there on your computer. It learns from examples, not rules.
>
> Finally, the test: 16 pictures Pip has never seen.
>
> **Pip:** Hmm... I know this one!
>
> **Pip:** I passed! You are a fantastic teacher!
>
> **Narrator:** Clear, close-up, well-labeled photos make a smarter robot. Missed a few? Dive again!
>
> Cell Field Trip. It runs offline, with no accounts, and it's ready for your classroom.

## Licenses

Remotion is free for individuals and for companies of up to three people; larger companies need a [company license](https://www.remotion.dev/license). It is only used to make the video, and no part of it is in the game. Check the terms of your ElevenLabs plan before reusing the two recordings elsewhere.
