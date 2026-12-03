import React from 'react';
import {AbsoluteFill, Audio, Easing, OffthreadVideo, Sequence, interpolate, random, spring, staticFile, useCurrentFrame} from 'remotion';
import {BODY, PIXEL} from './fonts';
import {Callout, END, FPS, HEIGHT, OUTRO, WIDTH, callouts, clips, f, lines, steps} from './timeline';

// The game's own colours.
export const PAPER = '#f6edd9';
export const PAPER_2 = '#e9dcc0';
export const INK = '#1d2733';
export const INK_SOFT = '#55606e';
export const EMBER = '#e2672a';
export const TEAL = '#2f8f9d';
export const AQUA = '#5fe3ff';
export const GOLD = '#ffd23e';
export const NAVY = '#0c2233';

// Where things sit: the game on the left, the steps beside it, the words underneath.
const SCREEN = {x: 28, y: 28, w: 1600, h: 900};
const SIDE = {x: 1656, y: 28, w: 236};
const BAND = {y: 946, h: HEIGHT - 946};

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const panel: React.CSSProperties = {background: PAPER, border: `4px solid ${INK}`, boxShadow: '6px 6px 0 #050d14', borderRadius: 3, color: INK};

/** Pip's face, as the game draws it. */
export const PipFace: React.FC<{size: number; eye?: string}> = ({size, eye = AQUA}) => (
  <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges">
    <rect x="7" y="0" width="2" height="2" fill={eye} /><rect x="7.5" y="2" width="1" height="2" fill="#8a94a6" />
    <rect x="1" y="4" width="14" height="10" fill={PAPER} /><rect x="0" y="7" width="1" height="4" fill={EMBER} /><rect x="15" y="7" width="1" height="4" fill={EMBER} />
    <rect x="2" y="5" width="12" height="8" fill="#1e2a36" />
    <rect x="5" y="6" width="6" height="5" fill={eye} /><rect x="6" y="7" width="4" height="3" fill="#0c1118" /><rect x="6" y="7" width="1" height="1" fill="#fff" />
    <rect x="6" y="12" width="4" height="1" fill={eye} /><rect x="1" y="14" width="14" height="1" fill="#dccfb4" />
  </svg>
);

/** Deep water with a few specks drifting up, so the edges are not dead. */
const Backdrop: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{background: `radial-gradient(120% 90% at 30% 20%, #123a52 0%, ${NAVY} 55%, #071826 100%)`}}>
      {Array.from({length: 46}, (_, i) => {
        const size = 6 + Math.floor(random(`size${i}`) * 4) * 4;
        const speed = 0.25 + random(`speed${i}`) * 0.6;
        const y = HEIGHT + 40 - ((random(`y${i}`) * (HEIGHT + 80) + frame * speed) % (HEIGHT + 80));
        const x = random(`x${i}`) * WIDTH + Math.sin(frame / 50 + i) * 10;
        const colour = [AQUA, GOLD, EMBER, '#b98cff', '#7be08a'][i % 5];
        return <div key={i} style={{position: 'absolute', left: x, top: y, width: size, height: size, background: colour, opacity: 0.1 + random(`o${i}`) * 0.16}} />;
      })}
    </AbsoluteFill>
  );
};

/** The filmed gameplay, cut together. */
const Screen: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <div style={{position: 'absolute', left: SCREEN.x, top: SCREEN.y, width: SCREEN.w, height: SCREEN.h, overflow: 'hidden', background: '#06121c', boxShadow: `0 0 0 4px ${INK}, 0 0 0 7px #0a1a28, 10px 12px 0 7px #050d14`}}>
      {clips.map((clip, i) => {
        const next = clips[i + 1];
        const end = next ? next.at + (next.fade ?? 0) : OUTRO + 14;
        const local = frame - clip.at;
        const opacity = clip.fade ? interpolate(local, [0, clip.fade], [0, 1], clamp) : 1;
        const scale = clip.zoom ? interpolate(local, [0, (end - clip.at) * 0.86], [clip.zoom[0], clip.zoom[1]], {...clamp, easing: Easing.inOut(Easing.cubic)}) : 1;
        return (
          <Sequence key={i} from={clip.at} durationInFrames={end - clip.at}>
            <OffthreadVideo
              muted
              src={staticFile(`clips/${clip.take}.mp4`)}
              trimBefore={clip.start}
              playbackRate={clip.rate ?? 1}
              style={{width: '100%', height: '100%', opacity, transform: `scale(${scale})`, transformOrigin: clip.zoom ? `${clip.zoom[2]}% ${clip.zoom[3]}%` : undefined}}
            />
          </Sequence>
        );
      })}
    </div>
  );
};

/** The steps of the game, with the one on screen marked. */
const Steps: React.FC = () => {
  const frame = useCurrentFrame();
  const now = steps.reduce((at, [, start], i) => (frame >= start ? i : at), 0);
  return (
    <div style={{...panel, position: 'absolute', left: SIDE.x, top: SIDE.y, width: SIDE.w, padding: '14px 12px 12px', boxSizing: 'border-box'}}>
      <div style={{display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10}}>
        <PipFace size={40} />
        <div style={{font: `700 23px/1 ${PIXEL}`, color: EMBER, letterSpacing: '.06em'}}>HOW TO<br />PLAY</div>
      </div>
      {steps.map(([name, start], i) => {
        const on = i === now;
        const done = i < now;
        const pop = on ? spring({frame: frame - start, fps: FPS, config: {damping: 14, stiffness: 180}}) : 1;
        return (
          <div key={name} style={{display: 'flex', alignItems: 'center', gap: 9, height: 44, padding: '0 7px', margin: '4px 0', boxSizing: 'border-box', background: on ? '#ffe98a' : 'transparent', border: `3px solid ${on ? INK : 'transparent'}`, transform: `scale(${on ? 0.94 + pop * 0.06 : 1})`}}>
            <div style={{width: 24, height: 24, flex: 'none', display: 'grid', placeItems: 'center', background: done ? '#3f9b57' : on ? EMBER : PAPER_2, border: `2px solid ${INK}`, color: done || on ? '#fff' : INK_SOFT, font: `700 16px/1 ${BODY}`}}>{done ? '✓' : i + 1}</div>
            <div style={{font: `700 19px/1.05 ${BODY}`, color: done ? INK_SOFT : INK}}>{name}</div>
          </div>
        );
      })}
    </div>
  );
};

const Cap: React.FC<{children: string}> = ({children}) => (
  <div style={{display: 'inline-grid', placeItems: 'center', minWidth: 58, height: 54, padding: '0 14px', boxSizing: 'border-box', font: `700 ${children.length > 3 ? 24 : 30}px/1 ${BODY}`, color: PAPER, background: INK, borderRadius: 7, boxShadow: '0 5px 0 #000'}}>{children}</div>
);

const CALLOUT_TOP = 510;

/** A card under the steps: the key to press, or the number to remember. */
const CalloutCard: React.FC<{card: Callout}> = ({card}) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const enter = spring({frame: frame - f(card.from), fps: FPS, config: {damping: 13, stiffness: 170}});
  const leave = interpolate(t, [card.to - 0.2, card.to], [1, 0], clamp);
  return (
    <div style={{...panel, position: 'absolute', left: SIDE.x, top: CALLOUT_TOP, width: SIDE.w, padding: '14px 12px 16px', boxSizing: 'border-box', textAlign: 'center', opacity: Math.min(1, enter * 1.5) * leave, transform: `translateY(${(1 - enter) * 26}px) scale(${0.9 + enter * 0.1})`}}>
      {card.title ? <div style={{font: `700 20px/1 ${PIXEL}`, color: EMBER, letterSpacing: '.07em', textTransform: 'uppercase', marginBottom: 10}}>{card.title}</div> : null}
      {card.big ? <div style={{font: `700 84px/0.95 ${BODY}`, color: INK}}>{card.big}</div> : null}
      {card.big && card.sub ? <div style={{font: `700 21px/1.15 ${BODY}`, color: INK_SOFT, marginTop: 6}}>{card.sub}</div> : null}
      {card.rows?.map((row, i) => {
        const at = row.at ?? card.from;
        const pop = spring({frame: frame - f(at), fps: FPS, config: {damping: 12, stiffness: 200}});
        if (t < at) return <div key={i} style={{height: row.cap ? 112 : 62}} />;
        return (
          <div key={i} style={{margin: i ? '14px 0 0' : 0, transform: `scale(${0.7 + pop * 0.3})`, opacity: Math.min(1, pop * 2)}}>
            {row.cap ? <div style={{marginBottom: 10}}><Cap>{row.cap}</Cap></div> : null}
            <div style={{font: `700 ${row.cap ? 24 : 32}px/1.1 ${BODY}`, color: INK}}>{row.text}</div>
            {row.sub ? <div style={{font: `400 18px/1.2 ${BODY}`, color: INK_SOFT, marginTop: 3}}>{row.sub}</div> : null}
          </div>
        );
      })}
    </div>
  );
};

/** Pip, large, while Pip is the one talking. */
const PipSpeaking: React.FC<{from: number; to: number}> = ({from, to}) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const enter = spring({frame: frame - f(from), fps: FPS, config: {damping: 13, stiffness: 170}});
  const leave = interpolate(t, [to, to + 0.25], [1, 0], clamp);
  const bob = Math.sin(frame / 4.2) * 4;
  return (
    <div style={{...panel, position: 'absolute', left: SIDE.x, top: CALLOUT_TOP, width: SIDE.w, padding: '16px 12px 14px', boxSizing: 'border-box', textAlign: 'center', background: '#12303f', color: PAPER, opacity: Math.min(1, enter * 1.5) * leave, transform: `translateY(${(1 - enter) * 26}px)`}}>
      <div style={{transform: `translateY(${bob}px)`}}><PipFace size={150} /></div>
      <div style={{display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 5, height: 30, marginTop: 8}}>
        {Array.from({length: 7}, (_, i) => <div key={i} style={{width: 9, height: 6 + Math.abs(Math.sin(frame / 2.6 + i * 1.3)) * 22, background: AQUA}} />)}
      </div>
      <div style={{font: `700 22px/1 ${PIXEL}`, color: AQUA, letterSpacing: '.1em', marginTop: 10}}>PIP</div>
    </div>
  );
};

const Side: React.FC = () => {
  const t = useCurrentFrame() / FPS;
  return (
    <>
      <Steps />
      {callouts.filter((card) => t >= card.from - 0.05 && t < card.to).map((card) => <CalloutCard key={card.from} card={card} />)}
      {lines.filter((line) => line.voice === 'pip').map((line) => {
        const to = line.at + line.to - line.from;
        return t >= line.at - 0.15 && t < to + 0.25 ? <PipSpeaking key={line.at} from={line.at - 0.15} to={to} /> : null;
      })}
    </>
  );
};

/** What is being said, in words, under the picture. */
const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  for (const line of lines) {
    for (let i = 0; i < line.cues.length; i++) {
      const [from, to, text] = line.cues[i];
      const start = line.at + from - line.from - 0.06;
      const end = i + 1 < line.cues.length ? line.at + line.cues[i + 1][0] - line.from - 0.06 : line.at + to - line.from + 0.35;
      if (t < start || t >= end) continue;
      const enter = interpolate(t, [start, start + 0.14], [0, 1], clamp);
      const pip = line.voice === 'pip';
      return (
        <div style={{position: 'absolute', left: SCREEN.x, top: BAND.y, width: SCREEN.w, height: BAND.h - 14, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 18, opacity: enter, transform: `translateY(${(1 - enter) * 8}px)`}}>
          {pip ? <div style={{flex: 'none', padding: '7px 12px 8px', background: '#12303f', border: `3px solid ${AQUA}`, font: `700 22px/1 ${PIXEL}`, color: AQUA, letterSpacing: '.1em'}}>PIP</div> : null}
          <div style={{maxWidth: 1380, font: `700 42px/1.18 ${BODY}`, color: pip ? '#d9f8ff' : PAPER, textAlign: 'center', textWrap: 'balance', textShadow: '0 3px 0 #04101a'} as React.CSSProperties}>{text}</div>
        </div>
      );
    }
  }
  return null;
};

/** The game's name under the side panel, and how far through the video we are. */
const Footer: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <>
      <div style={{position: 'absolute', left: SIDE.x - 8, top: BAND.y + 14, width: SIDE.w + 16, textAlign: 'center', font: `700 31px/1 ${PIXEL}`, letterSpacing: '.01em', textShadow: '3px 3px 0 #04101a'}}>
        <span style={{color: GOLD}}>Cell</span> <span style={{color: PAPER}}>Field Trip</span>
        <div style={{font: `400 17px/1.2 ${BODY}`, color: '#9fc2d4', textShadow: 'none', marginTop: 9}}>A field trip you need<br />a shrink ray for</div>
      </div>
      <div style={{position: 'absolute', left: 0, bottom: 0, height: 6, width: WIDTH, background: '#06121c'}} />
      <div style={{position: 'absolute', left: 0, bottom: 0, height: 6, width: (WIDTH * frame) / OUTRO, background: EMBER}} />
    </>
  );
};

const Chip: React.FC<{children: string; delay: number}> = ({children, delay}) => {
  const frame = useCurrentFrame();
  const pop = spring({frame: frame - delay, fps: FPS, config: {damping: 12, stiffness: 190}});
  return <div style={{...panel, padding: '13px 24px 15px', font: `700 34px/1 ${BODY}`, transform: `scale(${pop})`, opacity: Math.min(1, pop * 2)}}>{children}</div>;
};

/** The closing card. useCurrentFrame() here counts from the start of the card. */
const Outro: React.FC = () => {
  const frame = useCurrentFrame();
  const enter = interpolate(frame, [0, 14], [0, 1], clamp);
  const title = spring({frame: frame - 6, fps: FPS, config: {damping: 14, stiffness: 120}});
  const rise = (delay: number): React.CSSProperties => {
    const p = interpolate(frame, [delay, delay + 12], [0, 1], {...clamp, easing: Easing.out(Easing.cubic)});
    return {opacity: p, transform: `translateY(${(1 - p) * 18}px)`};
  };
  return (
    <AbsoluteFill style={{opacity: enter, background: NAVY}}>
      <AbsoluteFill style={{overflow: 'hidden'}}>
        <OffthreadVideo muted src={staticFile('clips/title.mp4')} trimBefore={292} style={{width: '100%', height: '100%', transform: 'scale(1.34)', transformOrigin: '50% 0%', filter: 'blur(9px) brightness(.5) saturate(1.15)'}} />
      </AbsoluteFill>
      <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', textAlign: 'center'}}>
        <div style={{transform: `translateY(${bobY(frame)}px)`, ...rise(0)}}><PipFace size={132} /></div>
        <div style={{font: `700 150px/1 ${PIXEL}`, textShadow: '8px 8px 0 #04101a', marginTop: 12, transform: `scale(${0.8 + title * 0.2})`, opacity: Math.min(1, title * 1.6)}}>
          <span style={{color: GOLD}}>Cell</span> <span style={{color: PAPER}}>Field Trip</span>
        </div>
        <div style={{font: `400 40px/1.2 ${BODY}`, color: '#d5eaf4', marginTop: 16, ...rise(14)}}>Ride through a living cell. Photograph its organelles. Teach a robot to know them.</div>
        <div style={{display: 'flex', gap: 26, marginTop: 46}}>
          <Chip delay={46}>Runs offline</Chip>
          <Chip delay={66}>No accounts</Chip>
          <Chip delay={90}>Ready for your classroom</Chip>
        </div>
        <div style={{font: `700 34px/1 ${BODY}`, color: AQUA, marginTop: 52, ...rise(112)}}>github.com/devanwaltonai-blip/cell-field-trip</div>
        <div style={{font: `400 28px/1 ${BODY}`, color: '#d5eaf4', marginTop: 18, ...rise(120)}}>Installation guide · Teacher’s guide for NGSS MS-LS1-2 · How to play</div>
      </AbsoluteFill>
      <div style={{position: 'absolute', left: 0, right: 0, bottom: 30, textAlign: 'center', font: `400 21px/1 ${BODY}`, color: '#8fb0c2', ...rise(130)}}>All gameplay was filmed in the game itself, played by a script. The voices are computer-generated.</div>
    </AbsoluteFill>
  );
};

const bobY = (frame: number): number => Math.sin(frame / 9) * 6;

/** One recording per voice; each line plays its own stretch of it. */
const Voices: React.FC = () => (
  <>
    {lines.map((line) => {
      const lead = Math.min(0.06, line.from);
      const tail = 0.18;
      return (
        <Sequence key={`${line.voice}${line.at}`} from={f(line.at - lead)} durationInFrames={f(line.to - line.from + lead + tail)}>
          <Audio src={staticFile(`audio/${line.voice}.mp3`)} trimBefore={f(line.from - lead)} volume={line.voice === 'pip' ? 0.95 : 1} />
        </Sequence>
      );
    })}
  </>
);

export const HowToPlay: React.FC = () => {
  const frame = useCurrentFrame();
  const open = interpolate(frame, [0, 10], [1, 0], clamp);
  const close = interpolate(frame, [END - 16, END - 2], [0, 1], clamp);
  return (
    <AbsoluteFill style={{background: NAVY}}>
      <Backdrop />
      <Screen />
      <Side />
      <Captions />
      <Footer />
      <Sequence from={OUTRO}><Outro /></Sequence>
      <Voices />
      <AbsoluteFill style={{background: '#000', opacity: Math.max(open, close), pointerEvents: 'none'}} />
    </AbsoluteFill>
  );
};
