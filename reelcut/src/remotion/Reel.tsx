import {Video} from '@remotion/media';
import {TransitionSeries, linearTiming} from '@remotion/transitions';
import React, {useMemo} from 'react';
import {AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {useFonts} from './fonts';
import {Graphics} from './Graphics';
import {layoutSegments, mapCaptions, paginate} from './layout';
import {getPresentation} from './presentations';
import type {CaptionStyle, EditorProps, Zoom} from './types';
import {HEIGHT, WIDTH} from './types';

/* ---------- Footage ---------- */

const coverRect = (srcW: number, srcH: number, framingX: number) => {
  const scale = Math.max(WIDTH / srcW, HEIGHT / srcH);
  const w = srcW * scale;
  const h = srcH * scale;
  return {width: w, height: h, left: -(w - WIDTH) * (framingX / 100), top: -(h - HEIGHT) / 2};
};

const containRect = (srcW: number, srcH: number) => {
  const scale = Math.min(WIDTH / srcW, HEIGHT / srcH);
  const w = srcW * scale;
  const h = srcH * scale;
  return {width: w, height: h, left: (WIDTH - w) / 2, top: (HEIGHT - h) / 2};
};

const Footage: React.FC<{
  src: string;
  blurSrc?: string;
  trimBefore: number;
  fit: EditorProps['fit'];
  framingX: number;
  sourceWidth: number;
  sourceHeight: number;
}> = ({src, blurSrc, trimBefore, fit, framingX, sourceWidth, sourceHeight}) => {
  const isVertical = sourceHeight >= sourceWidth;
  if (fit === 'cover' || isVertical) {
    const r = coverRect(sourceWidth, sourceHeight, framingX);
    return (
      <AbsoluteFill style={{overflow: 'hidden'}}>
        <Video src={src} trimBefore={trimBefore} objectFit="fill" style={{position: 'absolute', ...r}} />
      </AbsoluteFill>
    );
  }
  const fg = containRect(sourceWidth, sourceHeight);
  return (
    <AbsoluteFill style={{overflow: 'hidden', backgroundColor: 'black'}}>
      {blurSrc ? (
        <Video src={blurSrc} trimBefore={trimBefore} muted objectFit="fill" style={{position: 'absolute', inset: 0, width: WIDTH, height: HEIGHT}} />
      ) : null}
      <Video src={src} trimBefore={trimBefore} objectFit="fill" style={{position: 'absolute', ...fg}} />
    </AbsoluteFill>
  );
};

/* ---------- Zooms ---------- */

const zoomScale = (zoom: Zoom, frame: number) => {
  const local = frame - zoom.from;
  const ease = Easing.bezier(0.33, 0, 0.2, 1);
  switch (zoom.kind) {
    case 'punch':
      return zoom.scale;
    case 'push':
      return interpolate(local, [0, zoom.duration], [1, zoom.scale], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
    case 'smooth': {
      const ramp = Math.min(10, Math.floor(zoom.duration / 3));
      return interpolate(local, [0, ramp, zoom.duration - ramp, zoom.duration], [1, zoom.scale, zoom.scale, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
        easing: ease,
      });
    }
  }
};

const ZoomLayer: React.FC<{zooms: Zoom[]; children: React.ReactNode}> = ({zooms, children}) => {
  const frame = useCurrentFrame();
  const active = zooms.find((z) => frame >= z.from && frame < z.from + z.duration);
  const scale = active ? zoomScale(active, frame) : 1;
  return (
    <AbsoluteFill style={{transform: `scale(${scale})`, transformOrigin: '50% 40%'}}>{children}</AbsoluteFill>
  );
};

/* ---------- Captions ---------- */

const captionTextStyle = (style: CaptionStyle): React.CSSProperties => ({
  fontFamily: style.font === 'Montserrat' ? 'Montserrat' : `"${style.font}"`,
  fontWeight: style.font === 'Montserrat' ? 900 : 400,
  fontSize: style.size,
  lineHeight: 1.02,
  color: style.color,
  textTransform: style.uppercase ? 'uppercase' : 'none',
  WebkitTextStroke: style.stroke > 0 ? `${style.stroke}px black` : undefined,
  paintOrder: 'stroke fill',
  textShadow: '0 10px 30px rgba(0,0,0,0.45)',
  letterSpacing: style.font === 'Anton' ? '0.01em' : '-0.01em',
});

const Captions: React.FC<{props: EditorProps}> = ({props}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {captionStyle: style} = props;
  const pages = useMemo(() => {
    const layout = layoutSegments(props.segments, props.transitions);
    return paginate(mapCaptions(layout, props.captions), style.mode);
  }, [props.segments, props.transitions, props.captions, style.mode]);

  if (!style.enabled) return null;
  const page = pages.find((p) => frame >= p.from && frame < p.to);
  if (!page) return null;

  const pop = spring({frame: frame - page.from, fps, config: {damping: 12, stiffness: 260, mass: 0.6}});
  const base = captionTextStyle(style);

  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      <div
        style={{
          position: 'absolute',
          left: 60,
          right: 60,
          top: `${style.y}%`,
          transform: `translateY(-50%) scale(${interpolate(pop, [0, 1], [0.72, 1])})`,
          textAlign: 'center',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          columnGap: style.size * 0.26,
          rowGap: style.size * 0.02,
        }}
      >
        {page.words.map((w) => {
          const spoken = frame >= w.from;
          const isActive = style.mode === 'single' || (spoken && frame < (page.words[page.words.indexOf(w) + 1]?.from ?? page.to));
          return (
            <span
              key={w.index}
              style={{
                ...base,
                color: style.mode === 'single' ? style.color : isActive ? style.highlight : style.color,
                opacity: style.mode === 'group' && !spoken ? 0.55 : 1,
                display: 'inline-block',
                transform: style.mode === 'group' && isActive ? 'scale(1.08)' : undefined,
              }}
            >
              {w.text}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/* ---------- Progress bar ---------- */

const ProgressBar: React.FC<{color: string}> = ({color}) => {
  const frame = useCurrentFrame();
  const {durationInFrames} = useVideoConfig();
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      <div style={{position: 'absolute', top: 0, left: 0, height: 12, width: `${(frame / (durationInFrames - 1)) * 100}%`, backgroundColor: color}} />
    </AbsoluteFill>
  );
};

/* ---------- Composition ---------- */

export const Reel: React.FC<EditorProps> = (props) => {
  useFonts();
  const layout = useMemo(() => layoutSegments(props.segments, props.transitions), [props.segments, props.transitions]);

  const series: React.ReactNode[] = [];
  for (const seg of layout.segments) {
    series.push(
      <TransitionSeries.Sequence key={seg.id} durationInFrames={seg.durationInFrames} premountFor={30} name={`Clip ${seg.index + 1}`}>
        <Footage
          src={props.src}
          blurSrc={props.blurSrc}
          trimBefore={seg.trimBefore}
          fit={props.fit}
          framingX={props.framingX}
          sourceWidth={props.sourceWidth}
          sourceHeight={props.sourceHeight}
        />
      </TransitionSeries.Sequence>,
    );
    if (seg.transitionOut) {
      series.push(
        <TransitionSeries.Transition
          key={`${seg.id}-t`}
          presentation={getPresentation(seg.transitionOut.type)}
          timing={linearTiming({durationInFrames: seg.transitionOut.frames})}
        />,
      );
    }
  }

  return (
    <AbsoluteFill style={{backgroundColor: 'black'}}>
      {props.src ? (
        <ZoomLayer zooms={props.zooms}>
          <TransitionSeries>{series}</TransitionSeries>
        </ZoomLayer>
      ) : null}
      <Graphics graphics={props.graphics} accent={props.captionStyle.highlight} />
      <Captions props={props} />
      {props.progressBar ? <ProgressBar color={props.captionStyle.highlight} /> : null}
    </AbsoluteFill>
  );
};
