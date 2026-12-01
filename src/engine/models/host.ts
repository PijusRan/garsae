// Faust voices (models running in an AudioWorklet, see ../faust): physical models for the looped saxophone, the string
// ensemble, choir, felt piano, glass bells and the walking, muted and 808 basses, and drum kits for the lo-fi, techno,
// dub, ambient pulse, trip hop and motorik genres. The tile's generator decides every note and hit; the model plays it.
// The models load once per engine, in the background (models/bank.ts). A voice asked for before they have loaded
// joins in as soon as they have; until then its notes are dropped, which the tile's fade-in covers.
//
// For listening tests (compare.html), a tile can also have alternates: candidate voices (or drum kits) to compare
// against the one it ships with. All of them take the same notes, and only the chosen one is heard. Alternates are
// registered in engine/alternates, which only the compare page and the smoke test load; the app never does.
import type { DrumKit } from '../faust/kit';
import type { TileId } from '../../tiles';
import type { Core, Instrument } from '../types';

export type { DrumKit };

/** The voices on Faust models. */
export type FaustName = 'strings' | 'choir' | 'piano' | 'bells' | 'walk' | 'muted' | 'b808';
/** The voices on recordings (samples/sampler.ts): the sax tiles. */
export type SampledName = 'sax' | 'saxtenor' | 'saxchords' | 'saxlead';
export type ModelName = FaustName | SampledName;
/** The genres that play on Faust kits. */
export type KitName = 'lofi' | 'techno' | 'dub' | 'ambient' | 'triphop' | 'motorik' | 'rnb';
export type Vowel = 'oo' | 'oh' | 'ah';

export interface ModelVoice {
  output: AudioNode;
  /** A note at t held for `hold` seconds (struck models ring on regardless). */
  note(t: number, midi: number, hold: number, vel: number): void;
  /** The choir's vowel, moving from t. */
  setVowel?(vowel: Vowel, t: number): void;
}

export interface ModelHost {
  create(name: ModelName): ModelVoice;
  createKit(name: KitName, main: AudioNode, echo: AudioNode | null): DrumKit;
  /** Fetches every recording now; an offline render waits for this, as it cannot wait for them mid-take. */
  loadSamples(): Promise<void>;
}

/** A candidate voice for a melodic tile: it plays into `dest` and takes the same notes as the tile's own voice. */
export interface NoteAlternate {
  kind: 'notes';
  label: string;
  create(core: Core, dest: AudioNode): ModelVoice;
}

/** A candidate kit for a drum tile: it takes the same hits as the tile's own kit, into the genre's bus and echo. */
export interface HitAlternate {
  kind: 'hits';
  label: string;
  create(core: Core, main: AudioNode, echo: AudioNode | null): DrumKit;
}

/**
 * A candidate generator for a tile: a whole instrument that decides its own notes. It runs beside the tile's own
 * generator, so switching is still instant, but the two play different notes: it compares what is played, not how.
 */
export interface GeneratorAlternate {
  kind: 'generator';
  label: string;
  create(core: Core): Instrument;
}

export type Alternate = (NoteAlternate | HitAlternate | GeneratorAlternate) & {
  /** The listening round it was added in; the compare page puts the newest round first, marked for testing. */
  round: number;
};

/** Per tile, the candidates to compare against its own voice, in the order the compare page offers them (B, C, ...). */
export type Alternates = Partial<Record<TileId, Alternate[]>>;

export interface Compare {
  alternates: Alternates;
  /** Which is heard: 0 the tiles' own voices, k their k-th alternate (tiles with fewer play their own). */
  choice: number;
  listeners: Set<() => void>;
}

export interface Models {
  /** Set once loaded. */
  host: ModelHost | null;
  ready: Promise<ModelHost>;
}

/** A tile's model voice, playing into `dest`. */
export function modelVoice(core: Core, name: ModelName, dest: AudioNode): ModelVoice {
  const output = new GainNode(core.ctx, { gain: 1 });
  output.connect(dest);
  let voice: ModelVoice | null = null;
  let vowel: { vowel: Vowel; t: number } | null = null;
  const attach = (host: ModelHost) => {
    voice = host.create(name);
    voice.output.connect(output);
    if (vowel) voice.setVowel?.(vowel.vowel, Math.max(vowel.t, core.ctx.currentTime));
  };
  if (core.models.host) attach(core.models.host);
  else core.models.ready.then(attach, () => {});
  return {
    output,
    note: (t, midi, hold, vel) => voice?.note(t, midi, hold, vel),
    setVowel(v, t) {
      vowel = { vowel: v, t };
      voice?.setVowel?.(v, t);
    },
  };
}

/**
 * Listening tests: one gain per voice (its own, slot 0, then alternates at their slots in the tile's list), all into
 * `dest`, with only the chosen one open. They follow the compare choice as it changes.
 */
export function compareGains(core: Core, slots: number[], dest: AudioNode): GainNode[] {
  const { ctx } = core;
  const gains = slots.map(() => new GainNode(ctx, { gain: 0 }));
  for (const g of gains) g.connect(dest);
  const follow = (at = ctx.currentTime) => {
    // A choice none of these voices has (a tile with fewer alternates, or of another kind) plays the tile's own.
    const choice = core.compare && slots.includes(core.compare.choice) ? core.compare.choice : 0;
    gains.forEach((g, i) => g.gain.setTargetAtTime(slots[i] === choice ? 1 : 0, at, 0.008));
  };
  follow(0);
  core.compare?.listeners.add(() => follow());
  return gains;
}

/** A tile's alternates of one kind (none outside listening tests), each with its slot: its place in the tile's whole list, from 1. */
export function alternatesOf<K extends Alternate['kind']>(
  core: Core,
  id: TileId,
  kind: K,
): { alt: Extract<Alternate, { kind: K }>; slot: number }[] {
  return (core.compare?.alternates[id] ?? [])
    .map((alt, i) => ({ alt, slot: i + 1 }))
    .filter((x): x is { alt: Extract<Alternate, { kind: K }>; slot: number } => x.alt.kind === kind);
}

/** A genre's Faust kit, playing into `main` and `echo`; hits before the kits have loaded are dropped. */
export function modelKit(core: Core, name: KitName, main: AudioNode, echo: AudioNode | null): DrumKit {
  let kit: DrumKit | null = null;
  const attach = (host: ModelHost) => (kit = host.createKit(name, main, echo));
  if (core.models.host) attach(core.models.host);
  else core.models.ready.then(attach, () => {});
  return { hit: (voice, t, vel, opts, echo) => kit?.hit(voice, t, vel, opts, echo) };
}

/**
 * The voice a melodic tile plays its notes on: `own` (its usual voice, built into the destination it is given), or in
 * listening tests, its own and its alternates side by side, all taking the same notes, only the chosen one heard.
 */
export function compared(core: Core, id: TileId, dest: AudioNode, own: (dest: AudioNode) => ModelVoice): ModelVoice {
  const alts = alternatesOf(core, id, 'notes');
  if (!alts.length) return own(dest);
  const gains = compareGains(core, [0, ...alts.map((a) => a.slot)], dest);
  const voices = [own(gains[0]), ...alts.map((a, i) => a.alt.create(core, gains[i + 1]))];
  return {
    output: dest,
    note: (t, midi, hold, vel) => voices.forEach((v) => v.note(t, midi, hold, vel)),
    setVowel: (vowel, t) => voices.forEach((v) => v.setVowel?.(vowel, t)),
  };
}

/**
 * A tile's instrument: `own`, or in listening tests, its own and its alternate generators running side by side, each
 * deciding its own notes, only the chosen one heard.
 */
export function comparedGenerator(core: Core, id: TileId, own: Instrument): Instrument {
  const alts = alternatesOf(core, id, 'generator');
  if (!alts.length) return own;
  const all = [own, ...alts.map((a) => a.alt.create(core))];
  const output = new GainNode(core.ctx, { gain: 1 });
  const gains = compareGains(core, [0, ...alts.map((a) => a.slot)], output);
  all.forEach((inst, i) => inst.output?.connect(gains[i]));
  return {
    output,
    activate: (t) => all.forEach((i) => i.activate?.(t)),
    deactivate: () => all.forEach((i) => i.deactivate?.()),
    step: (s) => all.forEach((i) => i.step?.(s)),
    setEvolution: (e) => all.forEach((i) => i.setEvolution?.(e)),
    setKey: (root) => all.forEach((i) => i.setKey?.(root)),
    setTempo: (bpm) => all.forEach((i) => i.setTempo?.(bpm)),
  };
}

/** The voice a tile on a physical model plays its notes on (see `compared` for listening tests). */
export function tileVoice(core: Core, name: ModelName, dest: AudioNode): ModelVoice {
  return compared(core, name, dest, (d) => modelVoice(core, name, d));
}
