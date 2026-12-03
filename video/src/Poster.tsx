import React from 'react';
import {AbsoluteFill, OffthreadVideo, staticFile} from 'remotion';
import {BODY, PIXEL} from './fonts';
import {AQUA, GOLD, INK, PAPER, PipFace} from './HowToPlay';

/** The still that stands in for the video in the README: the title screen, with a play button. */
export const Poster: React.FC = () => (
  <AbsoluteFill style={{background: '#0c2233', overflow: 'hidden'}}>
    <OffthreadVideo muted src={staticFile('clips/title.mp4')} trimBefore={100} style={{width: '100%', height: '100%', transform: 'scale(1.25)', transformOrigin: '50% 0%'}} />
    <AbsoluteFill style={{background: 'linear-gradient(180deg, #0000 55%, #04101acc 100%)'}} />
    <div style={{position: 'absolute', left: 70, bottom: 64, display: 'flex', alignItems: 'center', gap: 30}}>
      <div style={{width: 150, height: 150, borderRadius: 75, background: '#e2672a', border: `6px solid ${INK}`, boxShadow: '8px 8px 0 #04101a', display: 'grid', placeItems: 'center'}}>
        <div style={{width: 0, height: 0, marginLeft: 14, borderTop: '36px solid transparent', borderBottom: '36px solid transparent', borderLeft: `60px solid ${PAPER}`}} />
      </div>
      <div>
        <div style={{font: `700 64px/1 ${PIXEL}`, color: PAPER, textShadow: '5px 5px 0 #04101a'}}><span style={{color: GOLD}}>How</span> to play</div>
        <div style={{font: `700 36px/1 ${BODY}`, color: AQUA, marginTop: 14, textShadow: '3px 3px 0 #04101a'}}>The two-minute overview</div>
      </div>
    </div>
    <div style={{position: 'absolute', right: 70, bottom: 64}}><PipFace size={150} /></div>
  </AbsoluteFill>
);
