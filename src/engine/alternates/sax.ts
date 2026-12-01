// Round 8: the sax loops' pedals. The same horn and looper (faust/dsp/sax.dsp, instruments/sax.ts) through other
// settings of its pedals, so A/B hears only what the effects do to it. The tile ships the deep, frozen setting.
import sax from '../faust/gen/sax';
import type { NoteAlternate } from '../models/host';
import { faustVoice } from './faust';

export { sax };

/** The sax with its pedals set to `controls` (oct, shim, wet; see sax.dsp), at `trim` to match the tile's loudness. */
const pedals = (label: string, trim: number, controls: Record<string, number>): NoteAlternate =>
  faustVoice(label, sax, 6, 1, trim, () => ({}), false, controls);

/** The setting the tile was first tested with: the octave half up, a little shimmer, half the hall. */
export const octaveSax = (trim: number) => pedals('Octave and shimmer', trim, { oct: 0.5, shim: 0.3, wet: 0.5 });

/** Just the horn in its hall: no octave under it, no shimmer. */
export const cleanSax = (trim: number) => pedals('Clean horn', trim, { oct: 0, shim: 0, wet: 0.35 });
