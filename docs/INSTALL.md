# Installing Cell Field Trip

There are two ways to get the game onto a computer.

- **[Set it up from this repository](#set-it-up-on-one-computer)**: a few commands, about five minutes, needs the internet once. Do this on your own computer first.
- **[Make a portable folder](#put-it-on-classroom-computers)** and copy it to the classroom computers: nothing is installed on them, and they never need the internet.

Once it is set up, the game never goes online. There are no accounts and nothing to sign in to.

## What you need

| | |
|---|---|
| Computer | Windows 10 or 11, macOS, or Linux. A laptop or desktop: it is not a tablet or phone app, and it does not run on a Chromebook. |
| Graphics | Anything that can show 3D in a web browser (WebGL 2). That is nearly every computer from the last eight years or so. |
| Controls | A mouse is much nicer than a trackpad for aiming and zooming. The arrow keys work too. |
| Sound | Headphones if you can, or play with the sound off (the **M** key). |
| Disk space | About 750 MB for the full set-up from this repository. The portable folder is smaller. |
| For setting up | [Node.js](https://nodejs.org) version 22.12 or newer, and an internet connection for the one-time download. |

The game was built and tested on a Windows 11 desktop with a dedicated graphics card. It lowers its own picture quality when a computer cannot keep up, and there is a Low setting on the title screen, but it has not been tried on low-powered school laptops, or on a Mac or Linux. **Try it on one of your classroom computers before the lesson.**

## Set it up on one computer

1. **Install Node.js.** Download the LTS version from [nodejs.org](https://nodejs.org) and run the installer with its default choices. To check it worked, open a terminal (on Windows: press Start, type `powershell`, press Enter) and run:

   ```
   node --version
   ```

   It should print `v22.12.0` or something higher.

2. **Get the game's files.** Either download them as a zip (the green **Code** button on the repository page, then **Download ZIP**, then unzip it), or, if you have Git:

   ```
   git clone https://github.com/devanwaltonai-blip/cell-field-trip.git
   ```

3. **Open a terminal in the game's folder.** On Windows, open the folder in File Explorer, click the address bar, type `powershell` and press Enter. Or, in a terminal you already have open:

   ```
   cd cell-field-trip
   ```

4. **Download what the game is built from.** This is the step that needs the internet. It takes a minute or two.

   ```
   npm install
   ```

5. **Start the game.**

   ```
   npm start
   ```

   A window opens on the title screen. From now on, `npm start` in this folder is all you need.

## Put it on classroom computers

On the computer you just set up, run:

```
npm run portable
```

This makes a folder inside `dist`, named for your kind of computer: `Cell Field Trip (Windows)`, `Cell Field Trip (Mac)` or `Cell Field Trip (Linux)`. On Windows it is about 380 MB.

1. Copy that whole folder to each classroom computer, with a USB stick, a shared drive, or whatever your school uses to hand out files. Zipping it first makes it quicker to copy (right-click, **Compress to ZIP file**), but it must be unzipped again on the other end (right-click, **Extract All**): opening the zip is not enough.
2. On each computer, open the folder and double-click **Cell Field Trip**.
3. If you like, right-click **Cell Field Trip**, choose **Create shortcut**, and move the shortcut to the desktop.

Keep the folder together. The game needs the files beside it, so move the whole folder, never just the one file.

A portable folder runs on the same kind of computer it was made on. To cover both Windows laptops and Macs, run `npm run portable` once on each kind.

**Tested:** the Windows folder, on Windows 11. **Not yet tested:** the Mac and Linux folders. On a Mac, the first time you open the app macOS will say it cannot check it for malicious software; if your Mac allows it, right-click the app and choose **Open**, or allow it under **System Settings → Privacy & Security**.

### On school-managed computers

Some schools only let approved programs run. If Windows shows “This app has been blocked by your system administrator”, or nothing happens when you double-click, the game has not been approved on that computer, and that is your IT team's call to make. Things they may want to know:

- The program is Electron (the same engine behind many desktop apps) showing a local web page. It is not installed, does not need administrator rights, and adds nothing to the system. Deleting the folder removes it completely.
- It makes no network connections. The page's content security policy only allows files from its own folder.
- It keeps three small things on the computer, in the user's own app data: the best score, the picture-quality choice and whether sound is on. Students' photos live only in memory and are gone when the window closes.
- The camera and microphone are never used. The “photos” are pictures of the game's own 3D scene.

## Check that it works

On the title screen, press **Start the trip** and click through Pip's three messages. You should see the submarine dive toward a golden wall and through a purple gate. Click once in the window to take control of the camera, then move the mouse. If you can look around and a click takes a picture, everything is working.

The first time the game opens there is a short “Warming up the shrink ray” screen while it builds the cell. That is normal.

## If something goes wrong

| What you see | What to do |
|---|---|
| `npm` or `node` “is not recognized” | Node.js is not installed, or the terminal was open while you installed it. Close the terminal, open a new one, and try `node --version`. |
| `npm install` stops with a network error | The download was blocked or interrupted. Check the connection (school networks sometimes block it) and run `npm install` again; it picks up where it left off. |
| `npm install` says the Node version is not supported | Install a newer Node.js. The game needs 22.12 or newer. |
| “The page has not been built” | Run `npm start` rather than starting Electron directly. `npm start` builds the page first. |
| “This computer could not start 3D graphics” | The graphics driver is switched off or very old. Update the graphics driver, or try another computer. |
| The picture stutters | On the title screen, change **Picture: Auto** to **Picture: Low**. Close other programs. Plug the laptop in: many laptops slow their graphics on battery. |
| The mouse does not move the camera | Click once inside the window. The game only takes the mouse after a click, and gives it back when you press **Esc**. |
| No sound | Press **M**, or use the **Sound** button on the title screen. Check the computer's own volume. |
| Windows says “Windows protected your PC” | Choose **More info**, then **Run anyway**. On a school-managed laptop this may need your IT team. |

## Updating and removing

- **To update** a set-up made from this repository: download the new files (or `git pull`), then run `npm install` and `npm start` again. Then make a fresh portable folder and copy it out.
- **To remove** it: delete the folder. To also clear the saved best score on Windows, delete `%APPDATA%\Cell Field Trip`.
