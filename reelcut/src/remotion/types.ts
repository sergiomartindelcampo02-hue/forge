import type {Caption} from '@remotion/captions';

export type {Caption};

export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;

/** A kept range of the source video, in seconds of source time. */
export type Segment = {
  id: string;
  start: number;
  end: number;
  /** Disabled segments stay in the project (so they can be restored) but are not in the edit. */
  disabled?: boolean;
};

export type TransitionType = 'cut' | 'fade' | 'slide-up' | 'wipe' | 'zoom-blur' | 'flash';

export type Transition = {
  type: TransitionType;
  frames: number;
};

export type ZoomKind = 'punch' | 'smooth' | 'push';

/** Timed in output frames. */
export type Zoom = {
  id: string;
  from: number;
  duration: number;
  scale: number;
  kind: ZoomKind;
};

export type GraphicType = 'hook' | 'lower-third' | 'keyword' | 'cta';

/** Timed in output frames. */
export type Graphic = {
  id: string;
  type: GraphicType;
  from: number;
  duration: number;
  text: string;
  subtext?: string;
};

export type CaptionMode = 'single' | 'group';
export type CaptionFont = 'Anton' | 'Archivo Black' | 'Montserrat';

export type CaptionStyle = {
  enabled: boolean;
  mode: CaptionMode;
  font: CaptionFont;
  /** Font size in px on the 1080x1920 canvas. */
  size: number;
  color: string;
  highlight: string;
  /** Vertical center of the captions as % of canvas height. */
  y: number;
  uppercase: boolean;
  /** Stroke width in px. */
  stroke: number;
};

export type FitMode = 'cover' | 'blur';

export type EditorProps = {
  src: string;
  /** Pre-blurred 270x480 background used by the "blur" fit for horizontal footage. */
  blurSrc?: string;
  sourceWidth: number;
  sourceHeight: number;
  segments: Segment[];
  /** Keyed by the id of the segment the transition comes after. */
  transitions: Record<string, Transition>;
  /** Captions with timestamps relative to the source video (ms). */
  captions: Caption[];
  captionStyle: CaptionStyle;
  zooms: Zoom[];
  graphics: Graphic[];
  progressBar: boolean;
  fit: FitMode;
  /** Horizontal framing for cover mode, 0 = left edge, 50 = center, 100 = right edge. */
  framingX: number;
};

export const defaultCaptionStyle: CaptionStyle = {
  enabled: true,
  mode: 'single',
  font: 'Anton',
  size: 150,
  color: '#FFFFFF',
  highlight: '#FFD23F',
  y: 64,
  uppercase: true,
  stroke: 14,
};
