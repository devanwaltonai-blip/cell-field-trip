# Installing Cell Field Trip

There are three ways to get the game onto a computer.

- **[Download it](#download-it)**: the quickest way, and the one to use for a classroom. Nothing else has to be installed.
- **[Run it from the source](#run-it-from-the-source)**: a few commands, for anyone who wants to change the game.
- **[Make a portable folder yourself](#make-a-portable-folder-yourself)**: for a kind of computer there is no download for, such as Linux.

Once it is on a computer, the game never goes online. There are no accounts and nothing to sign in to.

## What you need

| | |
|---|---|
| Computer | Windows 10 or 11, or a Mac running macOS 13 or newer. A laptop or desktop: it is not a tablet or phone app, and it does not run on a Chromebook. |
| Graphics | Anything that can show 3D in a web browser (WebGL 2). That is nearly every computer from the last eight years or so. |
| Controls | A mouse is much nicer than a trackpad for aiming and zooming. The arrow keys work too. |
| Sound | Headphones if you can, or play with the sound off (the **M** key). |
| Disk space | About 400 MB once it is unzipped or installed. |

The game was built and played on a Windows 11 desktop with a dedicated graphics card. It lowers its own picture quality when a computer cannot keep up, and there is a Low setting on the title screen, but it has not been tried on low-powered school laptops. The Mac downloads are checked on GitHub's Macs before they are published: the Apple-chip one plays one whole game there, and the Intel one is only checked to open, because GitHub's Intel Macs cannot draw 3D graphics. No person has tried either on a real Mac yet. **Try it on one of your classroom computers before the lesson.**

## Download it

Get the file for your computer from the [website](https://devanwaltonai-blip.github.io/cell-field-trip/#download) or the [latest release](https://github.com/devanwaltonai-blip/cell-field-trip/releases/latest).

| Computer | File |
|---|---|
| Windows 10 or 11 | `CellFieldTrip-Windows.zip` |
| Mac with an Apple chip (M1 or newer, late 2020 onwards) | `CellFieldTrip-Mac-AppleChip.dmg` |
| Older Mac with an Intel chip | `CellFieldTrip-Mac-Intel.dmg` |

Not sure which Mac you have? Apple menu → **About This Mac**. “Chip: Apple M…” means Apple chip. “Processor: Intel…” means Intel.

### On Windows

1. Download `CellFieldTrip-Windows.zip`.
2. Right-click the zip and choose **Extract All**. Opening the zip is not enough: the game has to be unzipped to run.
3. Open the new folder and double-click **Cell Field Trip**.
4. The first time, it offers to add a shortcut to the desktop and the Start menu. Say yes, and next time it is one click away.

Keep the folder together. The game needs the files beside it, so move the whole folder, never just the one file.

If a blue box says “Windows protected your PC”, choose **More info**, then **Run anyway**. Windows shows it because the game is not signed with a paid certificate.

### On a Mac

1. Download the file for your Mac and open it. A window with Cell Field Trip in it appears.
2. Drag **Cell Field Trip** into your **Applications** folder.
3. Open it from Applications. macOS says it cannot verify the app. Close that message with **Done**, OK or Cancel. Do not choose Move to Trash.
4. Open **System Settings → Privacy & Security**, scroll down, and choose **Open Anyway**. It asks for the Mac's password. You only do this once.

macOS asks because the game is not signed with a paid Apple certificate. The game never asks for the camera, the microphone or the network.

### On classroom computers

- **Windows:** unzip the game once, then copy the whole unzipped folder to each computer, with a USB stick, a shared drive, or whatever your school uses to hand out files. Nothing is installed, and no administrator is needed to run it.
- **Mac:** copy the downloaded `.dmg` to each Mac and repeat the steps above on each one.

### On school-managed computers

Some schools only let approved programs run. If Windows shows “This app has been blocked by your system administrator”, or nothing happens when you double-click, the game has not been approved on that computer, and that is your IT team's call to make. Things they may want to know:

- The program is Electron (the same engine behind many desktop apps) showing a local web page. On Windows it is not installed, does not need administrator rights, and adds nothing to the system beyond the shortcuts it offers. Deleting the folder removes it.
- It makes no network connections. The page's content security policy only allows files from its own folder.
- It keeps a few small things on the computer, in the user's own app data: the best score, the picture-quality choice, whether sound is on, and (on Windows) that it has already offered the shortcuts. Students' photos live only in memory and are gone when the window closes.
- The camera and microphone are never used. The “photos” are pictures of the game's own 3D scene.
- Every release comes with `SHA256SUMS.txt`, so a download can be checked against what was published. The downloads are built from this repository by [a public workflow](../.github/workflows/build.yml), and what is inside them is listed in the [third-party notices](../THIRD-PARTY-NOTICES.md).

## Run it from the source

You need [Node.js](https://nodejs.org) version 22.12 or newer, and an internet connection for the one-time download of what the game is built from. The full set-up takes about 750 MB.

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

## Make a portable folder yourself

On a computer set up from the source, run:

```
npm run portable
```

This makes a folder inside `dist`, named for your kind of computer: `Cell Field Trip (Windows)`, `Cell Field Trip (Mac)` or `Cell Field Trip (Linux)`. Copy that whole folder to another computer of the same kind and double-click **Cell Field Trip** inside it. On Windows the folder is about 380 MB.

This is how to get the game onto Linux, for which there is no download. The Windows folder has been tested on Windows 11; the Mac and Linux folders have not been tested.

`npm run dist` makes the same file the website offers (for the kind of computer you run it on), and `npm run smoke` starts that packaged app and plays one whole game in it as a check.

## Check that it works

On the title screen, press **Start the trip** and click through Pip's three messages. You should see the submarine dive toward a golden wall and through a purple gate. Click once in the window to take control of the camera, then move the mouse. If you can look around and a click takes a picture, everything is working.

The first time the game opens there is a short “Warming up the shrink ray” screen while it builds the cell. That is normal.

## If something goes wrong

| What you see | What to do |
|---|---|
| Windows: nothing happens, or it complains about missing files | The game is still inside the zip, or only one file was copied. Right-click the zip, choose **Extract All**, and open **Cell Field Trip** from the new folder. |
| Windows says “Windows protected your PC” | Choose **More info**, then **Run anyway**. On a school-managed laptop this may need your IT team. |
| The Mac says the app cannot be opened or verified | Close the message (not with Move to Trash), then **System Settings → Privacy & Security → Open Anyway**. |
| The Mac says the app “is not supported on this type of Mac” | The download was for the other kind of Mac. Apple-chip Macs and Intel Macs need different files. |
| “This computer could not start 3D graphics” | The graphics driver is switched off or very old. Update the graphics driver, or try another computer. |
| The picture stutters | On the title screen, change **Picture: Auto** to **Picture: Low**. Close other programs. Plug the laptop in: many laptops slow their graphics on battery. |
| The mouse does not move the camera | Click once inside the window. The game only takes the mouse after a click, and gives it back when you press **Esc**. |
| No sound | Press **M**, or use the **Sound** button on the title screen. Check the computer's own volume. |
| `npm` or `node` “is not recognized” | Node.js is not installed, or the terminal was open while you installed it. Close the terminal, open a new one, and try `node --version`. |
| `npm install` stops with a network error | The download was blocked or interrupted. Check the connection (school networks sometimes block it) and run `npm install` again; it picks up where it left off. |
| `npm install` says the Node version is not supported | Install a newer Node.js. The game needs 22.12 or newer. |
| “The page has not been built” | Run `npm start` rather than starting Electron directly. `npm start` builds the page first. |

Something else? Please [open an issue](https://github.com/devanwaltonai-blip/cell-field-trip/issues) and say which computer and system you have.

## Updating and removing

- **To update:** download the new version and use it in place of the old one. On Windows, delete the old folder; the shortcuts are offered again from the new one. For a set-up made from the source, download the new files (or `git pull`), then run `npm install` and `npm start` again.
- **To remove it on Windows:** delete the folder, and the **Cell Field Trip** shortcuts on the desktop and in the Start menu if you added them. To also clear the saved best score, delete `%APPDATA%\Cell Field Trip`.
- **To remove it on a Mac:** drag **Cell Field Trip** from Applications to the Trash. To also clear the saved best score, delete `~/Library/Application Support/Cell Field Trip`.
