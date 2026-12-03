// The game's own two typefaces, loaded straight from the game's folder so there is one copy of each.
import {continueRender, delayRender} from 'remotion';
import atkinson from '../../src/public/fonts/atkinson.ttf';
import pixelify from '../../src/public/fonts/pixelify-sans.ttf';

export const BODY = '"Atkinson", system-ui, sans-serif';
export const PIXEL = '"Pixelify Sans", "Courier New", monospace';

const waiting = delayRender('Loading the fonts');
Promise.all([
  new FontFace('Atkinson', `url(${atkinson})`, {weight: '400 700'}).load(),
  new FontFace('Pixelify Sans', `url(${pixelify})`, {weight: '400 700'}).load(),
]).then((faces) => {
  for (const face of faces) document.fonts.add(face);
  continueRender(waiting);
});
