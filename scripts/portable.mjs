// Makes a folder that runs Cell Field Trip by double-click, with nothing else to install:
//
//   npm run portable        ->  dist/Cell Field Trip (<platform>)/
//
// Copy that folder to each classroom computer (a USB stick or a shared drive will do). It is made
// for the kind of computer you run this on: build it on Windows for Windows, on a Mac for Macs.
//
// How: Electron, the program that shows the game, already sits in node_modules after "npm install".
// It runs whatever app it finds in its own resources/app folder, so the game is copied in there.
import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const electron = path.join(root, "node_modules", "electron", "dist");
if (!existsSync(electron)) { console.error('Electron is not installed yet. Run "npm install" first.'); process.exit(1); }

const built = spawnSync(process.execPath, [path.join(root, "scripts", "build.mjs")], { stdio: "inherit" });
if (built.status !== 0) process.exit(built.status ?? 1);

const platform = { win32: "Windows", darwin: "Mac", linux: "Linux" }[process.platform] ?? process.platform;
const out = path.join(root, "dist", `Cell Field Trip (${platform})`);
await fs.rm(out, { recursive: true, force: true });
await fs.mkdir(path.dirname(out), { recursive: true });
// keep the links inside Electron.app as links (a Mac app does not start without them)
await fs.cp(electron, out, { recursive: true, verbatimSymlinks: true });

let app, start;
if (process.platform === "darwin") {
  await fs.rename(path.join(out, "Electron.app"), path.join(out, "Cell Field Trip.app"));
  app = path.join(out, "Cell Field Trip.app", "Contents", "Resources", "app");
  start = "Cell Field Trip.app";
} else {
  const from = process.platform === "win32" ? "electron.exe" : "electron", to = process.platform === "win32" ? "Cell Field Trip.exe" : "cell-field-trip";
  await fs.rename(path.join(out, from), path.join(out, to));
  app = path.join(out, "resources", "app");
  start = to;
}
await fs.rm(path.join(path.dirname(app), "default_app.asar"), { force: true });
await fs.mkdir(app, { recursive: true });
await fs.cp(path.join(root, "web"), path.join(app, "web"), { recursive: true });
await fs.copyFile(path.join(root, "main.cjs"), path.join(app, "main.cjs"));
// the window's icon, and the one a desktop shortcut gets
await fs.mkdir(path.join(app, "build"), { recursive: true });
for (const icon of ["icon.png", "icon.ico"]) if (existsSync(path.join(root, "build", icon))) await fs.copyFile(path.join(root, "build", icon), path.join(app, "build", icon));
const pkg = JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8"));
await fs.writeFile(path.join(app, "package.json"), JSON.stringify({ name: pkg.name, productName: pkg.productName, version: pkg.version, description: pkg.description, main: pkg.main }, null, 2));
await fs.writeFile(path.join(out, "READ ME FIRST.txt"), [
  "Cell Field Trip",
  "",
  `To play: open "${start}" in this folder.`,
  "Keep the folder together: the game needs the files beside it, so move the whole folder, never just the one file.",
  "",
  "Nothing is installed and nothing is sent anywhere. To remove the game, delete this folder.",
  "",
].join("\r\n"));

let bytes = 0;
for (const entry of await fs.readdir(out, { recursive: true, withFileTypes: true }))
  if (entry.isFile()) bytes += (await fs.stat(path.join(entry.parentPath, entry.name))).size;
console.log(`Made ${path.relative(root, out)}: ${(bytes / 1e6).toFixed(0)} MB. Open "${start}" in it to play.`);
