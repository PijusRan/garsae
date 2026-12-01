// Round 8: the sax loops' pedals. The same horn and looper (faust/dsp/sax.dsp, instruments/sax.ts) through other
// settings of its pedals, so A/B hears only what the effects do to it.
import sax from '../faust/gen/sax';
import type { NoteAlternate } from '../models/host';
import { faustVoice } from './faust';

export { sax };

/** The sax with its pedals set to `controls` (oct, shim, wet; see sax.dsp), at `trim` to match the tile's loudness. */
const pedals = (label: string, trim: number, controls: Record<string, number>): NoteAlternate =>
  faustVoice(label, sax, 6, 1, trim, () => ({}), false, controls);

/** Just the horn in its hall: no octave under it, no shimmer. */
export const cleanSax = (trim: number) => pedals('Clean horn', trim, { oct: 0, shim: 0, wet: 0.35 });

/** The octave pedal up and the hall frozen: nearly a synth pad made of saxophone. */
export const frozenSax = (trim: number) => pedals('Deep and frozen', trim, { oct: 0.9, shim: 0.5, wet: 0.9 });
