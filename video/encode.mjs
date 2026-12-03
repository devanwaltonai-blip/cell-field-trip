// Turns the frames capture.cjs saved into the clips the video is cut from:
//
//   node encode.mjs <folder the frames are in>
//
// Out come public/clips/title.mp4, ride.mp4 and lab.mp4, and src/marks.json (at which frame each
// thing happened). The clips are big and can be made again, so git ignores them.
// The encoder is the ffmpeg that comes with Remotion: nothing else needs installing.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const here = path.dirname(fileURLToPath(import.meta.url));
const from = process.argv[2];
if (!from || !fs.existsSync(path.join(from, "marks.json"))) { console.error("Usage: node encode.mjs <folder with title/, ride/, lab/ and marks.json>"); process.exit(1); }
const marks = JSON.parse(fs.readFileSync(path.join(from, "marks.json"), "utf8"));
if (marks.every !== 1) { console.error("These frames were saved with CFT_EVERY set (a preview). Film again without it."); process.exit(1); }

const clips = path.join(here, "public", "clips");
fs.mkdirSync(clips, { recursive: true });
for (const name of Object.keys(marks.takes)) {
  const out = path.join(clips, `${name}.mp4`);
  // a keyframe every half second, so Remotion can jump to any frame quickly
  const run = spawnSync(process.execPath, [path.join(here, "node_modules", "@remotion", "cli", "remotion-cli.js"), "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-framerate", String(marks.fps), "-i", path.join(from, name, "%05d.jpg"),
    "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", "-g", "15", "-movflags", "+faststart", out], { cwd: here, stdio: "inherit" });
  if (run.status !== 0) process.exit(run.status ?? 1);
  console.log(`${name}.mp4  ${marks.takes[name].frames} frames  ${(fs.statSync(out).size / 1e6).toFixed(0)} MB`);
}
// a folder with only some of the takes (CFT_TAKES) updates those and keeps the marks of the rest
const file = path.join(here, "src", "marks.json");
const before = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
fs.writeFileSync(file, JSON.stringify({ ...before, ...marks, takes: { ...before.takes, ...marks.takes } }, null, 1) + "\n");
console.log("src/marks.json written.");
