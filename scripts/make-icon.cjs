"use strict";
// Draws the app icons: Pip's face on a square of deep water.
//   build/icon.png        512 px, Windows (window, taskbar)
//   build/icon.ico        the same picture for Windows shortcuts
//   build/icon-mac.png    1024 px with the margin macOS icons carry
//   docs/media/icon.svg   the same mark for the website
// Run with: npm run icon
const { app, BrowserWindow } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const OUT = path.join(__dirname, "..", "build");
const SITE = path.join(__dirname, "..", "docs", "media");

/** The mark on a 48-unit grid. Pip's face is the game's own 16-pixel drawing, two units to the pixel. */
function mark(id) {
  return `
    <defs>
      <linearGradient id="sea-${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#1c6a8c"/>
        <stop offset="1" stop-color="#0c2233"/>
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="44" height="44" rx="11" fill="url(#sea-${id})"/>
    <g shape-rendering="crispEdges">
      <rect x="6" y="9" width="2" height="2" fill="#ffd23e" opacity=".8"/><rect x="40" y="13" width="2" height="2" fill="#5fe3ff" opacity=".7"/>
      <rect x="39" y="37" width="2" height="2" fill="#e2672a" opacity=".8"/><rect x="7" y="36" width="2" height="2" fill="#7be08a" opacity=".7"/>
      <g transform="translate(8 7) scale(2)">
        <rect x="7" y="0" width="2" height="2" fill="#5fe3ff"/><rect x="7.5" y="2" width="1" height="2" fill="#8a94a6"/>
        <rect x="1" y="4" width="14" height="10" fill="#f6edd9"/><rect x="0" y="7" width="1" height="4" fill="#e2672a"/><rect x="15" y="7" width="1" height="4" fill="#e2672a"/>
        <rect x="2" y="5" width="12" height="8" fill="#1e2a36"/>
        <rect x="5" y="6" width="6" height="5" fill="#5fe3ff"/><rect x="6" y="7" width="4" height="3" fill="#0c1118"/><rect x="6" y="7" width="1" height="1" fill="#fff"/>
        <rect x="6" y="12" width="4" height="1" fill="#5fe3ff"/><rect x="1" y="14" width="14" height="1" fill="#dccfb4"/>
      </g>
    </g>`;
}

// `inset` is the empty margin around the tile, in the mark's own 48-unit grid.
function svg(size, inset, id) {
  const scale = (48 - inset * 2) / 44;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="${size}" height="${size}"><g transform="translate(24 24) scale(${scale}) translate(-24 -24)">${mark(id)}</g></svg>`;
}

/** Renders both pictures side by side in one hidden window and hands back the frame, with how many screen pixels make up one unit of its layout. */
function draw() {
  return new Promise((resolve, reject) => {
    const win = new BrowserWindow({ width: 1536, height: 1024, show: false, frame: false, transparent: true, useContentSize: true, webPreferences: { offscreen: true } });
    const giveUp = setTimeout(() => reject(Error("The icons could not be drawn.")), 20000);
    let loaded = false, done = false;
    // An offscreen window hands over each frame it paints.
    win.webContents.on("paint", (_event, _dirty, image) => {
      if (!loaded || done || image.isEmpty()) return;
      done = true;
      clearTimeout(giveUp);
      resolve({ image, scale: image.getSize().width / 1536 });
    });
    win.webContents.once("did-finish-load", () => {
      // Wait for the finished picture, then ask for one more frame.
      setTimeout(() => { loaded = true; win.webContents.invalidate(); }, 600);
    });
    void win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(
      `<body style="margin:0;background:transparent;overflow:hidden;display:flex;align-items:flex-start">${svg(1024, 4.7, "mac")}${svg(512, 2, "win")}</body>`));
  });
}

/** An .ico is a small table of contents followed by one PNG per size. */
function ico(image) {
  const pictures = [16, 24, 32, 48, 64, 256].map((size) => ({ size, png: image.resize({ width: size, height: size, quality: "best" }).toPNG() }));
  const header = Buffer.alloc(6 + 16 * pictures.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pictures.length, 4);
  let offset = header.length;
  pictures.forEach(({ size, png }, i) => {
    const at = 6 + 16 * i;
    header.writeUInt8(size === 256 ? 0 : size, at);
    header.writeUInt8(size === 256 ? 0 : size, at + 1);
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(png.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...pictures.map((p) => p.png)]);
}

app.whenReady().then(async () => {
  try {
    fs.mkdirSync(OUT, { recursive: true });
    fs.mkdirSync(SITE, { recursive: true });
    const { image, scale } = await draw();
    const cut = (x, size) => image.crop({ x: Math.round(x * scale), y: 0, width: Math.round(size * scale), height: Math.round(size * scale) }).resize({ width: size, height: size, quality: "best" });
    // Apple's icon grid leaves about a tenth of the canvas empty on each side, so the Mac picture is drawn with a wider margin.
    fs.writeFileSync(path.join(OUT, "icon-mac.png"), cut(0, 1024).toPNG());
    const windows = cut(1024, 512);
    fs.writeFileSync(path.join(OUT, "icon.png"), windows.toPNG());
    fs.writeFileSync(path.join(OUT, "icon.ico"), ico(windows));
    fs.writeFileSync(path.join(SITE, "icon.svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${mark("site").replace(/\n\s*/g, "")}</svg>\n`);
    console.log("Wrote icon.png, icon.ico and icon-mac.png in", OUT, "and icon.svg in", SITE);
    app.exit(0);
  } catch (error) {
    console.error(error.message);
    app.exit(1);
  }
});
