// The Baritone sax tile's references, all synthesized, on the tile's looper and echo (instruments/sax.ts). Round 10:
// the subtone model the recordings replaced (faust/dsp/sax.dsp). Round 9: the STK reed before it
// (faust/dsp/sax_reed.dsp). Round 8: the subtone model through other settings of its pedals.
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

/** The subtone model, on its own pedals: called not a real saxophone. */
export const subtoneSax = (trim: number) => faustVoice('Subtone model', sax, 6, 1.2, trim);

/** The STK reed sax the tile first shipped on, on its deep, frozen pedals: called an accordion. */
export const reedSax = (trim: number) => faustVoice('Reed model', saxReed, 6, 1, trim);
