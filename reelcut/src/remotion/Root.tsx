import {Composition} from 'remotion';
import {getDuration} from './layout';
import {Reel} from './Reel';
import {defaultCaptionStyle, FPS, HEIGHT, WIDTH, type EditorProps} from './types';

const defaultProps: EditorProps = {
  src: '',
  sourceWidth: 1080,
  sourceHeight: 1920,
  segments: [],
  transitions: {},
  captions: [],
  captionStyle: defaultCaptionStyle,
  zooms: [],
  graphics: [],
  progressBar: false,
  fit: 'cover',
  framingX: 50,
};

export const RemotionRoot: React.FC = () => (
  <Composition
    id="Reel"
    component={Reel}
    fps={FPS}
    width={WIDTH}
    height={HEIGHT}
    durationInFrames={FPS}
    defaultProps={defaultProps}
    calculateMetadata={({props}) => ({durationInFrames: getDuration(props)})}
  />
);
