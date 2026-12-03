"use strict";
/*
  Cell Field Trip for the desktop.

  The whole game is the page in web/ (built from src/ by "npm run build").
  It is served to the window from this computer through the app:// scheme,
  so the vision model loads with fetch and nothing needs the internet.

  Developer extras:
    electron . --drive <script.cjs> [--out <dir>]   run a scripted play-through
    electron . --level=<name>                       passed on to the page as ?level=
    electron . --drive <script.cjs> --film [--size=1920x1080] [--zoom=1.5]
                                                    a scripted play-through that is filmed frame by frame
*/
const { app, BrowserWindow, Menu, dialog, protocol, net, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");

const ROOT = __dirname;
const SITE = path.join(ROOT, "web");
const args = process.argv.slice(1);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  if (i >= 0) return args[i + 1] ?? "";
  const eq = args.find((a) => a.startsWith(`--${name}=`));
  return eq ? eq.slice(name.length + 3) : null;
};
const DRIVE = flag("drive");
const OUT = flag("out") || path.join(ROOT, "shots");
const QUERY = args.filter((a) => /^--(level|quality|mute|seed|film)(=|$)/.test(a)).map((a) => a.slice(2)).join("&");
const FILM = args.includes("--film");
const [FILM_W, FILM_H] = (flag("size") || "1920x1080").split("x").map(Number);
const FILM_ZOOM = Number(flag("zoom")) || 1.5;

app.setName("Cell Field Trip");
if (process.platform === "win32") app.setAppUserModelId("app.cellfieldtrip.desktop");

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } },
]);

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: FILM ? FILM_W : 1280,
    height: FILM ? FILM_H : 800,
    useContentSize: FILM,
    minWidth: 960,
    minHeight: 600,
    show: false,
    backgroundColor: "#0c2233",
    autoHideMenuBar: true,
    title: "Cell Field Trip",
    icon: path.join(ROOT, "build", "icon.png"),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      ...(FILM ? { zoomFactor: FILM_ZOOM } : {}),
    },
  });
  win.once("ready-to-show", () => {
    if (DRIVE) return win.showInactive();
    win.show();
    setTimeout(offerShortcuts, 1500);
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith("app://cell/")) event.preventDefault();
  });
  win.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    if (input.key === "F11") { win.setFullScreen(!win.isFullScreen()); event.preventDefault(); }
    if (input.key === "F12" && !app.isPackaged) win.webContents.toggleDevTools();
  });
  void win.loadURL(`app://cell/index.html${QUERY || DRIVE ? `?${[QUERY, DRIVE ? "driven" : ""].filter(Boolean).join("&")}` : ""}`);
  win.on("closed", () => { win = null; });
  if (DRIVE) void drive(win);
}

/**
 * The Windows download has no installer, so the first time the app runs from a new place it offers
 * to add itself to the desktop and the Start menu.
 */
function addShortcuts() {
  const places = [app.getPath("desktop"), path.join(app.getPath("appData"), "Microsoft", "Windows", "Start Menu", "Programs")];
  for (const folder of places) {
    const link = path.join(folder, "Cell Field Trip.lnk");
    shell.writeShortcutLink(link, fs.existsSync(link) ? "replace" : "create", {
      target: process.execPath,
      cwd: path.dirname(process.execPath),
      description: "Cell Field Trip",
      icon: path.join(ROOT, "build", "icon.ico"),
      iconIndex: 0,
      appUserModelId: "app.cellfieldtrip.desktop",
    });
  }
}
async function offerShortcuts() {
  if (!app.isPackaged || process.platform !== "win32" || !win || process.env.CFT_NO_PROMPTS) return;
  const note = path.join(app.getPath("userData"), "shortcuts.json");
  try {
    // Asked already for this copy of the app.
    if (JSON.parse(fs.readFileSync(note, "utf8")).target === process.execPath) return;
  } catch {}
  const { response } = await dialog.showMessageBox(win, {
    type: "question",
    title: "Cell Field Trip",
    message: "Add Cell Field Trip to the desktop and Start menu?",
    detail: "That makes it easy to open next time. You can delete the shortcuts whenever you like.",
    buttons: ["Add shortcuts", "Not now"],
    defaultId: 0,
    cancelId: 1,
  });
  if (response === 0) addShortcuts();
  try { fs.writeFileSync(note, JSON.stringify({ target: process.execPath })); } catch {}
}

/** Scripted play-through: the script gets helpers to run code in the page and save screenshots. */
async function drive(window) {
  const logs = [];
  window.webContents.on("console-message", (_e, level, message) => {
    const text = typeof level === "object" ? level.message : message;
    logs.push(text);
    if (process.env.CFT_VERBOSE) console.log("[page]", text);
  });
  let code = 0;
  try {
    await new Promise((resolve) => window.webContents.once("did-finish-load", resolve));
    fs.mkdirSync(OUT, { recursive: true });
    const run = (js) => window.webContents.executeJavaScript(`(async () => { const g = window.__cft; ${js} })()`, true);
    const shot = async (name) => {
      await run("await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))");
      const image = await window.webContents.capturePage();
      const file = path.join(OUT, `${name}.png`);
      fs.writeFileSync(file, image.toPNG());
      return file;
    };
    /** The window as it stands, as a JPEG (filming: the script has just drawn the frame it wants). */
    const grab = async (file, quality = 92) => {
      await run("await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))");
      const image = await window.webContents.capturePage();
      await fs.promises.writeFile(file, image.toJPEG(quality));
      return image.getSize();
    };
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const deadline = Date.now() + 60000;
    while (!(await run("return !!(g && g.ready)").catch(() => false))) {
      if (Date.now() > deadline) throw Error("The page never became ready.\n" + logs.slice(-20).join("\n"));
      await sleep(200);
    }
    const script = require(path.resolve(DRIVE));
    const result = await script({ run, shot, grab, sleep, out: OUT, logs });
    console.log(JSON.stringify(result ?? null, null, 2));
  } catch (error) {
    console.error(String(error?.stack ?? error));
    console.error(logs.slice(-30).join("\n"));
    code = 1;
  }
  app.exit(code);
}

app.whenReady().then(() => {
  protocol.handle("app", (request) => {
    const url = new URL(request.url);
    const file = path.normalize(path.join(SITE, decodeURIComponent(url.pathname)));
    if (!file.startsWith(SITE + path.sep)) return new Response("Not found", { status: 404 });
    return net.fetch(pathToFileURL(file).href);
  });
  Menu.setApplicationMenu(null);
  if (!fs.existsSync(path.join(SITE, "app.js"))) {
    console.error('The page has not been built. Run "npm run build" first.');
    app.exit(1);
    return;
  }
  createWindow();
  app.on("activate", () => { if (!win) createWindow(); });
});
app.on("window-all-closed", () => app.quit());
