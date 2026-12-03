import React from 'react';
import {Composition} from 'remotion';
import {HowToPlay} from './HowToPlay';
import {Poster} from './Poster';
import {END, FPS, HEIGHT, WIDTH} from './timeline';
import './fonts';

export const Root: React.FC = () => (
  <>
    <Composition id="HowToPlay" component={HowToPlay} durationInFrames={END} fps={FPS} width={WIDTH} height={HEIGHT} />
    {/* one frame long, but at the video's frame rate, so the frame it borrows from the title take is counted the same way */}
    <Composition id="Poster" component={Poster} durationInFrames={1} fps={FPS} width={WIDTH} height={HEIGHT} />
  </>
);
