import path from 'node:path';
import {bundle} from '@remotion/bundler';
import {makeCancelSignal, renderMedia, selectComposition} from '@remotion/renderer';
import {ROOT} from './config';
import type {EditorProps} from '../src/remotion/types';

let bundlePromise: Promise<string> | null = null;

/** Bundles the Remotion composition once per server start; later renders reuse it. */
export const getBundle = () => {
  if (!bundlePromise) {
    bundlePromise = bundle({
      entryPoint: path.join(ROOT, 'src', 'remotion', 'index.ts'),
      onProgress: () => undefined,
    }).catch((e) => {
      bundlePromise = null;
      throw e;
    });
  }
  return bundlePromise;
};

export const QUALITY_CRF = {high: 16, standard: 20, small: 26} as const;
export type Quality = keyof typeof QUALITY_CRF;

export const renderReel = async ({
  props,
  output,
  quality,
  onProgress,
  signal,
}: {
  props: EditorProps;
  output: string;
  quality: Quality;
  onProgress: (p: number, stage: string) => void;
  signal: {cancel?: () => void};
}) => {
  const {cancelSignal, cancel} = makeCancelSignal();
  signal.cancel = cancel;
  onProgress(0, 'Preparing');
  const serveUrl = await getBundle();
  const inputProps = props as unknown as Record<string, unknown>;
  const composition = await selectComposition({
    serveUrl,
    id: 'Reel',
    inputProps,
    browserExecutable: process.env.REMOTION_BROWSER_EXECUTABLE ?? null,
  });
  await renderMedia({
    composition,
    serveUrl,
    codec: 'h264',
    crf: QUALITY_CRF[quality],
    audioCodec: 'aac',
    audioBitrate: '192k',
    pixelFormat: 'yuv420p',
    outputLocation: output,
    inputProps,
    browserExecutable: process.env.REMOTION_BROWSER_EXECUTABLE ?? null,
    // Remotion is free for individuals and small teams; companies need a license (https://remotion.dev/license).
    licenseKey: process.env.REMOTION_LICENSE_KEY || null,
    isProduction: process.env.NODE_ENV === 'production',
    onProgress: ({progress, stitchStage}) => onProgress(progress, stitchStage === 'muxing' ? 'Finishing' : 'Rendering frames'),
    cancelSignal,
  });
};
