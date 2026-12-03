// Starts the packaged app and plays one short game in it (scripts/drive/smoke.cjs), to check that the
// copy people will download really runs: the window opens, the cell is drawn, the vision model is
// found inside the app, Pip trains and is tested.
//
//   npm run smoke                  the app "npm run dist" just packaged
//   npm run smoke -- path/to/app   a particular copy (the .exe, or the program inside the .app)
//
// It uses a throw-away profile, so it does not touch anyone's best score.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mac = process.platform === "darwin";
const given = process.argv.slice(2).find((a) => !a.startsWith("--"));
const work = mac
  ? path.join(os.homedir(), "Library", "Caches", "cell-field-trip-build")
  : path.join(process.env.LOCALAPPDATA ?? os.tmpdir(), "cell-field-trip-build");
const exe = given ?? (mac
  ? path.join(work, process.arch === "arm64" ? "mac-arm64" : "mac", "Cell Field Trip.app", "Contents", "MacOS", "Cell Field Trip")
  : path.join(work, "win-unpacked", "Cell Field Trip.exe"));
if (!fs.existsSync(exe)) { console.error(`No packaged app at ${exe}. Run "npm run dist" first.`); process.exit(1); }

console.log(`Checking ${exe}`);

// Some test machines have no graphics chip the app can use (GitHub's Intel Macs are virtual machines
// without one). There the first try ends with "Error creating WebGL context", and the game is tried
// again with the graphics drawn in software, which is slow but shows that everything else works.
const ways = [
  { name: "this computer's own graphics", switches: [] },
  { name: "software graphics (SwiftShader)", switches: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
  { name: "software graphics (OpenGL)", switches: ["--use-angle=gl"] },
];

function play(way) {
  return new Promise((resolve) => {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cell-field-trip-smoke-"));
    const started = Date.now();
    const app = spawn(exe, ["--drive", path.join(root, "scripts", "drive", "smoke.cjs"), "--mute", `--out=${path.join(profile, "shots")}`, `--user-data-dir=${profile}`, ...way.switches], { stdio: ["ignore", "pipe", "pipe"] });
    let said = "";
    app.stdout.on("data", (chunk) => { said += chunk; process.stdout.write(chunk); });
    app.stderr.on("data", (chunk) => { said += chunk; process.stderr.write(chunk); });
    const giveUp = setTimeout(() => { console.error("  FAIL  the app did not finish within 15 minutes"); app.kill(); }, 15 * 60 * 1000);
    app.on("error", (error) => { clearTimeout(giveUp); console.error(`  FAIL  the app could not be started: ${error.message}`); resolve({ ok: false, code: -1, noGraphics: false, seconds: 0 }); });
    app.on("exit", (code) => {
      clearTimeout(giveUp);
      try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
      resolve({ ok: code === 0 && /"ok": true/.test(said), code, noGraphics: /Error creating WebGL context|could not start 3D graphics/.test(said), seconds: Math.round((Date.now() - started) / 1000) });
    });
  });
}

let passed = false;
for (const way of ways) {
  if (way.switches.length) console.log(`
  This computer could not start 3D graphics. Trying again with ${way.name}.
`);
  const result = await play(way);
  if (result.ok) {
    console.log(`  ok    one whole game played in the packaged app, with ${way.name} (${result.seconds} s)`);
    passed = true;
    break;
  }
  console.log(`  FAIL  the packaged app did not get through a game with ${way.name} (exit code ${result.code})`);
  if (!result.noGraphics) break;
}
process.exit(passed ? 0 : 1);
