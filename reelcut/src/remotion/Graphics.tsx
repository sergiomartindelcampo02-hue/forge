import React from 'react';
import {AbsoluteFill, interpolate, Sequence, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import type {Graphic} from './types';

const FONT: React.CSSProperties = {fontFamily: 'Montserrat', fontWeight: 900, letterSpacing: '-0.02em'};

const useInOut = (duration: number, exit = 8) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const enter = spring({frame, fps, config: {damping: 14, stiffness: 180}});
  const leave = interpolate(frame, [duration - exit, duration], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return {frame, fps, enter, leave};
};

/** Big boxed headline at the top: the scroll-stopper for the first seconds. */
const Hook: React.FC<{g: Graphic; accent: string}> = ({g, accent}) => {
  const {enter, leave} = useInOut(g.duration);
  return (
    <AbsoluteFill style={{alignItems: 'center', top: 230, opacity: leave}}>
      <div
        style={{
          ...FONT,
          maxWidth: 900,
          fontSize: 84,
          lineHeight: 1.05,
          textAlign: 'center',
          color: '#111',
          backgroundColor: 'white',
          padding: '26px 40px 30px',
          borderRadius: 26,
          boxShadow: `0 16px 0 ${accent}`,
          transform: `scale(${interpolate(enter, [0, 1], [0.4, 1])}) rotate(${interpolate(enter, [0, 1], [-8, -2])}deg)`,
        }}
      >
        {g.text}
      </div>
    </AbsoluteFill>
  );
};

/** Name tag that slides in from the left. */
const LowerThird: React.FC<{g: Graphic; accent: string}> = ({g, accent}) => {
  const {enter, leave} = useInOut(g.duration);
  const x = interpolate(enter, [0, 1], [-700, 0]);
  return (
    <AbsoluteFill style={{opacity: leave}}>
      <div style={{position: 'absolute', left: 70, top: 1380, transform: `translateX(${x}px)`, display: 'flex', alignItems: 'stretch'}}>
        <div style={{width: 18, backgroundColor: accent, borderRadius: 9, marginRight: 22}} />
        <div>
          <div style={{...FONT, fontSize: 64, color: 'white', textShadow: '0 4px 18px rgba(0,0,0,0.6)'}}>{g.text}</div>
          {g.subtext ? (
            <div style={{...FONT, fontWeight: 800, fontSize: 40, color: accent, marginTop: 6, textShadow: '0 4px 18px rgba(0,0,0,0.6)'}}>
              {g.subtext}
            </div>
          ) : null}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** One huge word with a highlighter swipe behind it. */
const Keyword: React.FC<{g: Graphic; accent: string}> = ({g, accent}) => {
  const {frame, fps, leave} = useInOut(g.duration, 6);
  const pop = spring({frame, fps, config: {damping: 9, stiffness: 220, mass: 0.7}});
  const swipe = spring({frame: frame - 4, fps, config: {damping: 20}});
  return (
    <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', opacity: leave, top: -260}}>
      <div style={{position: 'relative', transform: `scale(${pop}) rotate(-3deg)`}}>
        <div
          style={{
            position: 'absolute',
            left: -30,
            right: -30,
            top: '18%',
            bottom: '8%',
            backgroundColor: accent,
            transformOrigin: 'left center',
            transform: `scaleX(${swipe}) skewX(-8deg)`,
          }}
        />
        <div style={{...FONT, position: 'relative', fontSize: 170, color: '#111', textTransform: 'uppercase', padding: '0 10px'}}>{g.text}</div>
      </div>
    </AbsoluteFill>
  );
};

/** Follow call-to-action pill with a bounce. */
const Cta: React.FC<{g: Graphic; accent: string}> = ({g, accent}) => {
  const {frame, fps, leave} = useInOut(g.duration);
  const drop = spring({frame, fps, config: {damping: 8, stiffness: 120}});
  const pulse = 1 + Math.sin(frame / 5) * 0.025;
  return (
    <AbsoluteFill style={{alignItems: 'center', opacity: leave}}>
      <div
        style={{
          position: 'absolute',
          top: 1450,
          transform: `translateY(${interpolate(drop, [0, 1], [400, 0])}px) scale(${pulse})`,
          display: 'flex',
          alignItems: 'center',
          gap: 26,
          backgroundColor: accent,
          color: '#111',
          padding: '28px 54px 28px 34px',
          borderRadius: 999,
          boxShadow: '0 18px 50px rgba(0,0,0,0.45)',
        }}
      >
        <div style={{width: 76, height: 76, borderRadius: 999, backgroundColor: '#111', color: accent, display: 'grid', placeItems: 'center', ...FONT, fontSize: 64}}>
          +
        </div>
        <div>
          <div style={{...FONT, fontSize: 60, lineHeight: 1}}>{g.text}</div>
          {g.subtext ? <div style={{...FONT, fontWeight: 800, fontSize: 34, marginTop: 6}}>{g.subtext}</div> : null}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const COMPONENTS = {hook: Hook, 'lower-third': LowerThird, keyword: Keyword, cta: Cta} as const;

export const Graphics: React.FC<{graphics: Graphic[]; accent: string}> = ({graphics, accent}) => (
  <>
    {graphics.map((g) => {
      const C = COMPONENTS[g.type];
      return (
        <Sequence key={g.id} from={g.from} durationInFrames={Math.max(1, g.duration)} name={g.type} layout="none">
          <C g={g} accent={accent} />
        </Sequence>
      );
    })}
  </>
);
