// The edit: which piece of filmed gameplay is on screen when, what is being said, and what the
// side panel points out. Times marked "s" are seconds; everything else is in frames at 30 a second.
// Frame numbers into the takes come from marks.json, which capture.cjs writes while it films.

export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;
export const f = (seconds: number): number => Math.round(seconds * FPS);

export type Take = 'title' | 'ride' | 'lab';

export interface Clip {
  /** the frame of the video this piece starts on */
  at: number;
  take: Take;
  /** the frame of the take it starts from */
  start: number;
  /** how fast it plays (1 = as filmed) */
  rate?: number;
  /** frames of cross-fade from the piece before; none is a hard cut */
  fade?: number;
  /** a slow push: scale at the start, scale at the end, and the point it grows from, in percent */
  zoom?: [number, number, number, number];
}

export const OUTRO = 2898;
export const END = 3120;

export const clips: Clip[] = [
  // the mission
  {at: 0, take: 'title', start: 0, zoom: [1.55, 1, 50, 13]},
  {at: 165, take: 'title', start: 262, fade: 10},
  // ride: the dive to the membrane, then through the gate and on to the first photo in one piece
  {at: 468, take: 'ride', start: 24, fade: 10},
  {at: 588, take: 'ride', start: 240},
  {at: 960, take: 'ride', start: 1936},
  // sugar, sonar, and the action shot the sugar set up
  {at: 1140, take: 'ride', start: 612, fade: 8},
  {at: 1326, take: 'ride', start: 1370},
  {at: 1440, take: 'ride', start: 790},
  // surprises: convoy, lysosome hunt, a mitochondrion splitting, the current, the calcium wave
  {at: 1548, take: 'ride', start: 1024, fade: 8},
  {at: 1604, take: 'ride', start: 1612},
  {at: 1655, take: 'ride', start: 3512},
  {at: 1779, take: 'ride', start: 4585},
  {at: 1846, take: 'ride', start: 4884},
  // the lab: album, naming the photos, training, the test, the report card
  {at: 1914, take: 'lab', start: 24, fade: 10},
  {at: 2025, take: 'lab', start: 150},
  {at: 2172, take: 'lab', start: 624, fade: 8},
  {at: 2382, take: 'lab', start: 846, fade: 8},
  {at: 2604, take: 'lab', start: 2040, fade: 8},
];

/** The steps listed in the side panel, and the frame each one starts on. */
export const steps: [string, number][] = [
  ['The mission', 0],
  ['Ride', 468],
  ['Photograph', 696],
  ['Sugar & sonar', 1140],
  ['Surprises', 1548],
  ['Teach Pip', 1914],
  ['Train Pip', 2172],
  ['Test Pip', 2382],
];

export type Voice = 'narrator' | 'pip';

export interface Line {
  voice: Voice;
  /** when it starts in the video, s */
  at: number;
  /** where it starts and ends in the voice's audio file, s */
  from: number;
  to: number;
  /** the captions: start and end in the audio file, s, and the words */
  cues: [number, number, string][];
}

// The gaps between sentences were measured from the recordings (ffmpeg silencedetect).
export const lines: Line[] = [
  {voice: 'narrator', at: 0.55, from: 0.03, to: 4.64, cues: [
    [0.03, 2.53, 'What if your next field trip needed a shrink ray?'],
    [2.78, 4.64, 'Welcome to Cell Field Trip!'],
  ]},
  {voice: 'pip', at: 5.9, from: 0.08, to: 9.71, cues: [
    [0.08, 1.31, 'Hi! I’m Pip.'],
    [1.57, 4.47, 'I’m a robot, and I want to learn the parts of a cell.'],
    [4.9, 7.48, 'The trouble is... I’ve never seen one!'],
    [7.91, 9.71, 'Will you take the pictures, and teach me?'],
  ]},
  {voice: 'narrator', at: 16.0, from: 6.12, to: 13.12, cues: [
    [6.12, 9.14, 'You ride a tiny submarine through a living animal cell.'],
    [9.57, 13.12, 'It steers itself along a set route, so your job is the camera.'],
  ]},
  {voice: 'narrator', at: 23.6, from: 14.67, to: 28.8, cues: [
    [14.67, 15.96, 'Move the mouse to look around.'],
    [16.44, 17.84, 'Put the square on an organelle,'],
    [18.1, 21.13, 'scroll to zoom in until it fills the frame, and click!'],
    [21.64, 24.55, 'Big, centered, and whole: that’s what scores.'],
    [24.99, 28.8, 'But you only get 24 shots of film, so make each one count.'],
  ]},
  {voice: 'narrator', at: 38.4, from: 30.36, to: 43.34, cues: [
    [30.36, 31.92, 'The cell reacts to you, too.'],
    [32.36, 36.15, 'Press F to toss some sugar, and watch a mitochondrion burn it for energy.'],
    [36.66, 39.26, 'Press R for a sonar ping, and see who answers.'],
    [39.69, 42.28, 'Catch a part while it’s busy, and that’s an action shot.'],
    [42.58, 43.34, 'Bonus points!'],
  ]},
  {voice: 'narrator', at: 52.0, from: 44.47, to: 56.18, cues: [
    [44.47, 45.64, 'And keep your eyes open.'],
    [45.94, 47.22, 'A lysosome on the hunt!'],
    [47.64, 51.18, 'A mitochondrion splitting in two: hold S for slow motion.'],
    [51.78, 54.0, 'A current that sweeps you away,'],
    [54.0, 56.18, 'and a calcium wave that lights up the whole cell.'],
  ]},
  {voice: 'narrator', at: 64.2, from: 57.42, to: 65.55, cues: [
    [57.42, 60.34, 'Then it’s back to the lab, where you become the teacher.'],
    [60.78, 62.51, 'Tell Pip what each photo shows.'],
    [62.94, 65.55, 'Careful: a wrong label teaches the wrong thing.'],
  ]},
  {voice: 'narrator', at: 72.8, from: 66.85, to: 73.36, cues: [
    [66.85, 70.97, 'Now Pip trains a real neural network on your pictures, right there on your computer.'],
    [71.41, 73.36, 'It learns from examples, not rules.'],
  ]},
  {voice: 'narrator', at: 79.8, from: 74.52, to: 78.42, cues: [
    [74.52, 78.42, 'Finally, the test: 16 pictures Pip has never seen.'],
  ]},
  {voice: 'pip', at: 84.2, from: 11.37, to: 13.36, cues: [
    [11.37, 12.0, 'Hmm...'],
    [12.35, 13.36, 'I know this one!'],
  ]},
  {voice: 'pip', at: 87.1, from: 14.73, to: 18.1, cues: [
    [14.73, 18.1, 'I passed! You are a fantastic teacher!'],
  ]},
  {voice: 'narrator', at: 90.9, from: 79.47, to: 84.91, cues: [
    [79.47, 82.94, 'Clear, close-up, well-labeled photos make a smarter robot.'],
    [83.42, 84.91, 'Missed a few? Dive again!'],
  ]},
  {voice: 'narrator', at: 97.0, from: 86.11, to: 91.25, cues: [
    [86.11, 87.11, 'Cell Field Trip.'],
    [87.48, 91.25, 'It runs offline, with no accounts, and it’s ready for your classroom.'],
  ]},
];

export interface Row {
  /** when this row pops in, s; the card's own start if left out */
  at?: number;
  /** a key cap to draw */
  cap?: string;
  text: string;
  /** small print under the text */
  sub?: string;
}

export interface Callout {
  /** s */
  from: number;
  to: number;
  title?: string;
  /** one big figure instead of rows */
  big?: string;
  sub?: string;
  rows?: Row[];
}

/** What the side panel points out, timed to the words. */
export const callouts: Callout[] = [
  {from: 23.6, to: 25.2, rows: [{cap: 'Mouse', text: 'Look around'}]},
  {from: 27.0, to: 30.45, rows: [{cap: 'Scroll', text: 'Zoom in'}, {at: 29.6, cap: 'Click', text: 'Take the photo'}]},
  {from: 30.55, to: 33.7, title: 'A good photo is', rows: [
    {text: 'Big', sub: 'up to 500 points'},
    {at: 31.05, text: 'Centered', sub: 'up to 300'},
    {at: 31.6, text: 'Whole', sub: 'up to 200'},
  ]},
  {from: 33.9, to: 37.7, title: 'Film', big: '24', sub: 'shots a trip'},
  {from: 40.4, to: 44.5, rows: [{cap: 'F', text: 'Toss sugar'}]},
  {from: 44.7, to: 47.6, rows: [{cap: 'R', text: 'Sonar ping'}]},
  {from: 48.3, to: 51.4, title: 'Action shot', big: '+400', sub: 'bonus points'},
  {from: 57.3, to: 59.3, rows: [{cap: 'S', text: 'Slow motion', sub: 'hold it down'}]},
  {from: 67.6, to: 72.3, rows: [{cap: '1–8', text: 'Name the part'}, {at: 69.8, cap: 'X', text: 'Toss a bad photo'}]},
  {from: 73.4, to: 79.2, title: 'Practice rounds', big: '40', sub: 'guess, check, adjust'},
  {from: 80.9, to: 83.8, title: 'The test', big: '16', sub: 'new pictures'},
  {from: 91.0, to: 96.3, title: 'Three stars', big: '14+', sub: 'right out of 16'},
];
