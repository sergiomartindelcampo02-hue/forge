import type {TransitionPresentation, TransitionPresentationComponentProps} from '@remotion/transitions';
import {fade} from '@remotion/transitions/fade';
import {slide} from '@remotion/transitions/slide';
import {wipe} from '@remotion/transitions/wipe';
import {AbsoluteFill, interpolate} from 'remotion';
import type {TransitionType} from './types';

type NoProps = Record<string, never>;

/** Outgoing clip pushes in and blurs, incoming clip settles from a zoomed blur. */
const ZoomBlur = ({
  children,
  presentationDirection,
  presentationProgress: p,
}: TransitionPresentationComponentProps<NoProps>) => {
  const entering = presentationDirection === 'entering';
  const scale = entering ? interpolate(p, [0, 1], [1.35, 1]) : interpolate(p, [0, 1], [1, 1.35]);
  const blur = entering ? interpolate(p, [0, 1], [24, 0]) : interpolate(p, [0, 1], [0, 24]);
  const opacity = entering ? interpolate(p, [0, 0.5], [0, 1], {extrapolateRight: 'clamp'}) : 1;
  return (
    <AbsoluteFill style={{transform: `scale(${scale})`, filter: `blur(${blur}px)`, opacity}}>
      {children}
    </AbsoluteFill>
  );
};

/** Hard cut hidden behind a white flash. */
const Flash = ({
  children,
  presentationDirection,
  presentationProgress: p,
}: TransitionPresentationComponentProps<NoProps>) => {
  if (presentationDirection === 'exiting') {
    return <AbsoluteFill style={{opacity: p < 0.5 ? 1 : 0}}>{children}</AbsoluteFill>;
  }
  const flash = 1 - Math.min(1, Math.abs(p - 0.5) * 2.2);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{opacity: p >= 0.5 ? 1 : 0}}>{children}</AbsoluteFill>
      <AbsoluteFill style={{backgroundColor: 'white', opacity: flash}} />
    </AbsoluteFill>
  );
};

export const getPresentation = (type: TransitionType): TransitionPresentation<any> => {
  switch (type) {
    case 'fade':
      return fade();
    case 'slide-up':
      return slide({direction: 'from-bottom'});
    case 'wipe':
      return wipe({direction: 'from-left'});
    case 'zoom-blur':
      return {component: ZoomBlur, props: {}};
    case 'flash':
      return {component: Flash, props: {}};
    default:
      return fade();
  }
};
