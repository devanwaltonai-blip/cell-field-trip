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

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cell-field-trip-smoke-"));
console.log(`Checking ${exe}`);
const started = Date.now();
const app = spawn(exe, ["--drive", path.join(root, "scripts", "drive", "smoke.cjs"), "--mute", `--out=${path.join(profile, "shots")}`, `--user-data-dir=${profile}`], { stdio: ["ignore", "pipe", "inherit"] });
let said = "";
app.stdout.on("data", (chunk) => { said += chunk; process.stdout.write(chunk); });
const giveUp = setTimeout(() => { console.error("  FAIL  the app did not finish within 15 minutes"); app.kill(); }, 15 * 60 * 1000);
app.on("error", (error) => { console.error(`  FAIL  the app could not be started: ${error.message}`); process.exit(1); });
app.on("exit", (code) => {
  clearTimeout(giveUp);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  const ok = code === 0 && /"ok": true/.test(said);
  console.log(ok ? `  ok    one whole game played in the packaged app (${Math.round((Date.now() - started) / 1000)} s)` : `  FAIL  the packaged app did not get through a game (exit code ${code})`);
  process.exit(ok ? 0 : 1);
});
