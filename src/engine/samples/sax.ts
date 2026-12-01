// The recorded saxophones the sax tiles play (see sampler.ts), one soft looped note every three semitones, each with
// the pitch it was measured at (cents off its note) and its loop, in seconds. Prepared from two libraries: each note
// decoded to 32 kHz, its loop's join crossfaded, its level evened out, saved as 16-bit FLAC (sax/README.md).
//   baritone  Karoryfer Samples' Bear Sax, a 1926 Conn baritone: its soft sustains and their own loops. CC0.
//   tenor     MTG Solo Sax (Music Technology Group, Universitat Pompeu Fabra, freesound.org): its soft notes,
//             looped here. CC BY 4.0, credited in the app's About sheet and the README.
import type { SampleSet } from './sampler';

const urls = import.meta.glob('./sax/*.flac', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const url = (file: string): string => urls[`./sax/${file}`];

export const BARITONE: SampleSet = {
  name: 'baritone',
  url,
  notes: [
    { file: 'bari_39.flac', midi: 39, cents: 0, loopStart: 1.20153, loopEnd: 4.80006 },
    { file: 'bari_42.flac', midi: 42, cents: 0, loopStart: 2.06734, loopEnd: 5.81878 },
    { file: 'bari_45.flac', midi: 45, cents: 0.0, loopStart: 1.50784, loopEnd: 5.00794 },
    { file: 'bari_48.flac', midi: 48, cents: -0.3, loopStart: 1.98834, loopEnd: 7.61234 },
    { file: 'bari_51.flac', midi: 51, cents: -0.2, loopStart: 2.02162, loopEnd: 8.96916 },
    { file: 'bari_54.flac', midi: 54, cents: 0.2, loopStart: 1.59813, loopEnd: 6.63594 },
    { file: 'bari_57.flac', midi: 57, cents: -0.8, loopStart: 1.06525, loopEnd: 7.35244 },
    { file: 'bari_60.flac', midi: 60, cents: -0.4, loopStart: 1.50503, loopEnd: 9.80519 },
    { file: 'bari_63.flac', midi: 63, cents: 0.3, loopStart: 2.18, loopEnd: 8.34397 },
    { file: 'bari_66.flac', midi: 66, cents: -0.1, loopStart: 2.00744, loopEnd: 7.27494 },
    { file: 'bari_68.flac', midi: 68, cents: -0.2, loopStart: 1.45822, loopEnd: 11.70681 },
  ],
};

export const TENOR: SampleSet = {
  name: 'tenor',
  url,
  notes: [
    { file: 'tenor_44.flac', midi: 44, cents: 13.8, loopStart: 1.24225, loopEnd: 2.99028 },
    { file: 'tenor_47.flac', midi: 47, cents: 15.5, loopStart: 1.26706, loopEnd: 3.07256 },
    { file: 'tenor_50.flac', midi: 50, cents: 7.4, loopStart: 1.45162, loopEnd: 3.50625 },
    { file: 'tenor_53.flac', midi: 53, cents: 16.6, loopStart: 1.33359, loopEnd: 3.22719 },
    { file: 'tenor_56.flac', midi: 56, cents: 9.6, loopStart: 1.46184, loopEnd: 3.55778 },
    { file: 'tenor_59.flac', midi: 59, cents: 10.7, loopStart: 1.4015, loopEnd: 3.40553 },
    { file: 'tenor_62.flac', midi: 62, cents: 17.1, loopStart: 1.46044, loopEnd: 3.53906 },
    { file: 'tenor_65.flac', midi: 65, cents: 19.2, loopStart: 1.4895, loopEnd: 3.60981 },
    { file: 'tenor_68.flac', midi: 68, cents: 14.4, loopStart: 1.71266, loopEnd: 4.16441 },
    { file: 'tenor_71.flac', midi: 71, cents: 20.1, loopStart: 1.44003, loopEnd: 3.49944 },
    { file: 'tenor_74.flac', midi: 74, cents: 23.3, loopStart: 1.33041, loopEnd: 3.22703 },
    { file: 'tenor_76.flac', midi: 76, cents: 35.5, loopStart: 1.32831, loopEnd: 3.22181 },
  ],
};
