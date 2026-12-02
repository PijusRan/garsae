// Alternates for listening tests: what compare.html offers as B, C, ... against each tile's own voice (A).
// To test a candidate, write its voice or kit, add it here, and set its trim so it plays as loud as the tile's own
// (npm run smoke -- --compare measures them). A melodic tile can take note voices if its notes go through compared()
// (models/host.ts); a drum tile can take kits; any tile can take a whole generator, to compare what it plays.
// Every new listening test is a new round: give its candidates the next round number and add it to ROUNDS with what
// to listen for. The compare page opens on the newest round, marked as the one to test. The app never imports this.
import kitBossa from '../faust/gen/kit_bossa';
import kitDnb from '../faust/gen/kit_dnb';
import kitHands from '../faust/gen/kit_hands';
import kitMotorikDamped from '../faust/gen/kit_motorik_damped';
import bassFretless from '../faust/gen/bass_fretless';
import strings from '../faust/gen/strings';
import pianoOld from '../faust/gen/piano_old';
import type { Alternate, Alternates, GeneratorAlternate, HitAlternate, ModelVoice, NoteAlternate } from '../models/host';
import { createFigureEveryBarArp } from './arp';
import { fluteWarm, warmFluteAlternate } from './flute';
import { brightDrone, sawPad } from './pads';
import { createSaxLoops } from '../instruments/sax';
import { createSaxChords, createSaxLead } from '../instruments/saxparts';
import { cleanSax, octaveSax, reedSax, sax, saxReed, subtoneSax } from './sax';
import type { Core, Instrument } from '../types';
import type { TileId } from '../../tiles';
import { faustKit, faustVoice, prepareFaust } from './faust';
import { synthKit } from '../drums/genres';
import flute from '../faust/gen/flute';
import { synth808, synthBells, synthChoir, synthMuted, synthPiano, synthStrings, synthWalk } from './synth';
import { rollBpm, rollKey } from '../../state/mix';
import { createSurprise, type SurpriseRoll } from '../../state/surprise';
import { oldSurpriseMix } from './surprise';

/** A voice whose output is scaled by `trim`, so it is compared at the tile's own loudness. */
function trimmed(label: string, trim: number, create: (core: Core, dest: AudioNode) => ModelVoice): NoteAlternate {
  return {
    kind: 'notes',
    label,
    create(core, dest) {
      const level = new GainNode(core.ctx, { gain: trim });
      level.connect(dest);
      return create(core, level);
    },
  };
}

/** A generator whose output is scaled by `trim`, so it is compared at the tile's own loudness. */
function trimmedGenerator(label: string, trim: number, create: (core: Core) => Instrument): GeneratorAlternate {
  return {
    kind: 'generator',
    label,
    create(core) {
      const inst = create(core);
      const level = new GainNode(core.ctx, { gain: trim });
      inst.output?.connect(level);
      return { ...inst, output: level };
    },
  };
}

/** The synth kit the five genres on Faust kits used to play. */
const oldSynthKit: HitAlternate = { kind: 'hits', label: 'Old synth kit', create: (core, main, echo) => synthKit(core, main, echo) };

/** The synth kit as a candidate, scaled by `trim` to play as loud as the tile's own kit. */
function trimmedSynthKit(label: string, trim: number): HitAlternate {
  return {
    kind: 'hits',
    label,
    create(core, main, echo) {
      const level = new GainNode(core.ctx, { gain: trim });
      level.connect(main);
      return synthKit(core, level, echo);
    },
  };
}

export interface Round {
  round: number;
  title: string;
  /** Decided and in the app: nothing left to test in it. */
  shipped?: boolean;
  /** What the test is for, and what to listen for. */
  listen: string;
}

/** Every listening round, oldest first. The last is the one being tested now. */
export const ROUNDS: Round[] = [
  {
    round: 1,
    title: 'Physical models',
    shipped: true,
    listen: 'Shipped. The synth voices the physical models replaced, kept for reference.',
  },
  {
    round: 2,
    title: 'Faust kits and basses',
    shipped: true,
    listen:
      'Lo-fi, techno, dub, ambient, trip hop, muted and 808 shipped on Faust; B is the synth they replaced. ' +
      'Hand drums, liquid DnB, bossa nova and fretless were not chosen; B is the Faust candidate.',
  },
  {
    round: 3,
    title: 'Arp motif, for focus',
    shipped: true,
    listen:
      'Shipped. A keeps one rhythm and shape, changing it only as the chord loop comes round and replacing it every ' +
      'few loops. B is the writer it replaced, a new figure every bar. The notes differ, so judge the feel.',
  },
  {
    round: 4,
    title: 'Motorik kit',
    shipped: true,
    listen:
      'Shipped: the open kit, a live room\'s undamped 1970s kit, with its snare played lighter than in the test. ' +
      'B is the dry, damped kit it replaced; C is the synth kit. Kept for reference.',
  },
  {
    round: 5,
    title: 'Surprise me, by style',
    shipped: true,
    listen:
      'Shipped. A picks a style first and fills it from that style, with the tempo from its drums, at least three ' +
      'sounds and no repeat of its last roll. B is the Surprise me it replaced, every part picked on its own at any ' +
      'tempo from 60 to 90. Kept for reference; R rolls new mixes.',
  },
  {
    round: 6,
    title: 'Softer pads, quieter strings, flute',
    shipped: true,
    listen:
      'Shipped: the softer Warm pad and Drone, String ensemble 4 dB quieter, and the synth flute (round 1) back on the ' +
      'Tape flute. B is what each replaced (the saw pad, the brighter drone, the earlier strings level, the ' +
      'waveguide flute); the warm additive flute in C of the flute was not chosen. Kept for reference.',
  },
  {
    round: 7,
    title: 'Felt piano, more realistic',
    shipped: true,
    listen:
      'Shipped, a little quieter than it was tested: the more realistic felt piano, with three strings on the lowest ' +
      'partials, inharmonicity rising to the treble, the hammer a seventh along the string, a felt contact noise and ' +
      'a soundboard body. B is the earlier Faust piano it replaced; C is the old synth voice. Kept for reference.',
  },
  {
    round: 8,
    title: 'Sax loops: the pedals',
    shipped: true,
    listen:
      'Shipped, for now: the deep, frozen setting, the octave pedal up and the hall nearly frozen. B is the setting ' +
      'the tile was first tested with (octave half up, a little shimmer); C is the clean horn in the hall. Kept for ' +
      'reference.',
  },
  {
    round: 9,
    title: 'Sax loops: deep and dreamy',
    shipped: true,
    listen:
      'Decided: neither. The subtone model (round 10\'s B) and the STK reed (B here) both did not sound like a real ' +
      'saxophone, and recordings replaced them in round 10. Kept for reference.',
  },
  {
    round: 10,
    title: 'Recorded saxophones, lots of delay',
    shipped: true,
    listen:
      'The sax tiles now play recordings: a 1926 Conn baritone (Baritone sax, A here) and a tenor (Tenor sax, Sax ' +
      'chords, Sax lead), each note looped and through a long stereo tape echo. B is the subtone model they ' +
      'replaced, on the same notes and the same echo. Shipped: the recordings. Kept for reference.',
  },
  {
    round: 11,
    title: 'Trippy sax pedals',
    listen:
      'All four sax tiles through a pedalboard: a slow phaser, tape warble and a stereo echo whose repeats climb an ' +
      'octave, with a reverse reverb that blooms after each note and a long hall shared on the master; Evolution ' +
      'sets how far the swirl and the shimmer go. B is the plain stereo echo they had before (the shared reverbs are ' +
      'on the tile, so B has them too). B writes its own notes, so judge the feel.',
  },
];

export const CURRENT_ROUND = ROUNDS[ROUNDS.length - 1].round;

const inRound = (round: number, ...alts: Omit<Alternate, 'round'>[]): Alternate[] =>
  alts.map((a) => ({ ...a, round }) as Alternate);

const OLD_SYNTH = 'Old synth voice';
const FAUST_KIT = 'Faust kit';
const FAUST_BASS = 'Faust model';
const PLAIN = 'Plain echo';

export const ALTERNATES: Alternates = {
  // The synth voices the physical models replaced.
  // Round 6: what the softer pad and drone, quieter strings and synth flute replaced, and the warm flute not chosen.
  flute: [
    ...inRound(6, faustVoice('Waveguide flute', flute, 2, 0.4, 0.29), warmFluteAlternate(0.207)),
  ],
  strings: [
    ...inRound(6, faustVoice('Earlier level', strings, 6, 1.2, 0.32, () => ({}), true)),
    ...inRound(1, trimmed(OLD_SYNTH, 0.61, synthStrings)),
  ],
  pad: inRound(6, trimmedGenerator('Saw pad', 1.059, sawPad)),
  drone: inRound(6, trimmedGenerator('Bright drone', 1.047, brightDrone)),
  // The synth voices the physical models replaced.
  choir: inRound(1, trimmed(OLD_SYNTH, 1.31, synthChoir)),
  // Round 7: the Faust piano the more realistic one replaced.
  piano: [...inRound(7, faustVoice('Earlier felt piano', pianoOld, 8, 0.6, 0.46)), ...inRound(1, trimmed(OLD_SYNTH, 1.3, synthPiano))],
  bells: inRound(1, trimmed(OLD_SYNTH, 1.1, synthBells)),
  walk: inRound(1, trimmed(OLD_SYNTH, 1.19, synthWalk)),
  // What the genres and basses chosen in round 2 replaced.
  lofi: inRound(2, oldSynthKit),
  techno: inRound(2, oldSynthKit),
  dub: inRound(2, oldSynthKit),
  ambient: inRound(2, oldSynthKit),
  triphop: inRound(2, oldSynthKit),
  muted: inRound(2, trimmed(OLD_SYNTH, 1, synthMuted)),
  b808: inRound(2, trimmed(OLD_SYNTH, 1, synth808)),
  // Round 2 candidates that were not chosen, kept for another listen.
  hands: inRound(2, faustKit(FAUST_KIT, kitHands, ['conga', 'conga', 'congaslap', 'tom', 'shaker'], 1.11)),
  dnb: inRound(2, faustKit(FAUST_KIT, kitDnb, ['kick', 'snare', 'hat', 'shaker', 'openhat'], 6.5)),
  bossa: inRound(2, faustKit(FAUST_KIT, kitBossa, ['kick', 'rim', 'shaker', 'hat'], 1.88)),
  fretless: inRound(2, faustVoice(FAUST_BASS, bassFretless, 2, 0.2, 1.93)),
  // Round 3: the writer the arp's rhythm motif replaced.
  arp: inRound(3, { kind: 'generator', label: 'Figure every bar', create: createFigureEveryBarArp }),
  // Round 10: the subtone model the recordings replaced. Round 9: the reed model before it. Round 8: the pedals the
  // reed was first tested with, and the clean horn.
  // Round 11: the sax tiles through only the plain stereo echo, before the pedalboard.
  saxtenor: inRound(11, trimmedGenerator(PLAIN, 1.23, (c) => createSaxLoops(c, 'saxtenor', false))),
  saxchords: inRound(11, trimmedGenerator(PLAIN, 1.27, (c) => createSaxChords(c, false))),
  saxlead: inRound(11, trimmedGenerator(PLAIN, 1.4, (c) => createSaxLead(c, false))),
  sax: [
    ...inRound(11, trimmedGenerator(PLAIN, 1.29, (c) => createSaxLoops(c, 'sax', false))),
    ...inRound(10, subtoneSax(1.01)),
    ...inRound(9, reedSax(1.35)),
    ...inRound(8, octaveSax(1.3), cleanSax(1.27)),
  ],
  // Round 4: the kits Motorik's open kit was chosen over.
  motorik: inRound(4, faustKit('Damped kit', kitMotorikDamped, ['kick', 'snare', 'hat', 'tom'], 2), trimmedSynthKit('Synth kit', 0.5)),
};

export const ALTERNATE_TILES = Object.keys(ALTERNATES) as TileId[];

/** A whole-mix generator to compare, for tests of Surprise me rather than of one tile's sound. */
export interface MixAlternate {
  round: number;
  label: string;
  /** A fresh generator, with its own memory of what it rolled. */
  create: () => () => SurpriseRoll;
}

/** Surprise me as the app has it, the A every mix candidate is compared against. */
export const MIX_CURRENT: Omit<MixAlternate, 'round'> = { label: 'Current', create: createSurprise };

export const MIX_ALTERNATES: MixAlternate[] = [
  // Round 5: the Surprise me the styles replaced, each part picked on its own.
  {
    round: 5,
    label: 'Parts on their own',
    create: () => () => ({ mix: oldSurpriseMix(), bpm: rollBpm(), key: rollKey(), style: 'Any' }),
  },
];

/** Compiles the Faust alternates for a context; await it before switching tiles on with alternates. */
export function prepareAlternates(ctx: BaseAudioContext): Promise<void> {
  return prepareFaust(ctx, [kitBossa, kitDnb, kitHands, kitMotorikDamped, bassFretless, strings, flute, fluteWarm, pianoOld, sax, saxReed]);
}

/** The round a tile's alternates belong to (its newest). */
export function roundOf(id: TileId): number {
  return Math.max(0, ...(ALTERNATES[id] ?? []).map((a) => a.round));
}

/** The labels a tile's slots go by: its own voice, then its alternates. */
export function slotLabels(id: TileId): string[] {
  return ['Current', ...(ALTERNATES[id] ?? []).map((a: Alternate) => a.label)];
}
