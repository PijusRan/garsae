// The sax loops' candidates. Round 8: the same horn and looper (faust/dsp/sax.dsp, instruments/sax.ts) through other
// settings of its pedals. Round 9: the STK reed model the subtone sax replaced (faust/dsp/sax_reed.dsp).
import sax from '../faust/gen/sax';
import saxReed from '../faust/gen/sax_reed';
import type { NoteAlternate } from '../models/host';
import { faustVoice } from './faust';

export { sax, saxReed };

/** The sax with its pedals set to `controls` (oct, shim, wet; see sax.lib), at `trim` to match the tile's loudness. */
const pedals = (label: string, trim: number, controls: Record<string, number>): NoteAlternate =>
  faustVoice(label, sax, 6, 1.2, trim, () => ({}), false, controls);

/** The setting the tile was first tested with: the octave half up, more shimmer, half the hall. */
export const octaveSax = (trim: number) => pedals('Octave and shimmer', trim, { oct: 0.5, shim: 0.3, wet: 0.5 });

/** Just the horn in its hall: no octave under it, no shimmer. */
export const cleanSax = (trim: number) => pedals('Clean horn', trim, { oct: 0, shim: 0, wet: 0.35 });

/** The STK reed sax the tile first shipped on, on its deep, frozen pedals: called an accordion. */
export const reedSax = (trim: number) => faustVoice('Reed model', saxReed, 6, 1, trim);
