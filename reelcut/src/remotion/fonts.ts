import '@fontsource/anton/400.css';
import '@fontsource/archivo-black/400.css';
import '@fontsource/montserrat/800.css';
import '@fontsource/montserrat/900.css';
import {useState} from 'react';
import {continueRender, delayRender} from 'remotion';

const FONT_FACES = ['400 100px Anton', '400 100px "Archivo Black"', '800 100px Montserrat', '900 100px Montserrat'];

let ready: Promise<unknown> | null = null;

const loadAll = () => {
  if (!ready) {
    ready = Promise.all(FONT_FACES.map((f) => document.fonts.load(f))).catch(() => undefined);
  }
  return ready;
};

/** Blocks rendering until the caption and graphics fonts are loaded, so the first frames aren't in a fallback font. */
export const useFonts = () => {
  useState(() => {
    const handle = delayRender('Loading fonts');
    loadAll().then(() => continueRender(handle));
    return handle;
  });
};
