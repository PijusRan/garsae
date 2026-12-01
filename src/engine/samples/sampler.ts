// Recorded instruments: the only sounds in Garsæ that are not synthesized (the sax tiles; samples/sax.ts). A set is
// a few looped notes; each note played takes the nearest, retuned by its measured pitch, and holds on its loop for
// as long as the note lasts. A set is fetched and decoded the first time a voice on it is made, so nobody downloads
// recordings they never hear; notes asked for before then are dropped, as the physical models' are before they load.
// Offline renders call loadSet first and wait for it.
import { cleanupAt } from '../params';
import { clamp } from '../random';
import type { ModelVoice } from '../models/host';

export interface SampleNote {
  file: string;
  /** The note it is a recording of, and how far off it was measured, in cents. */
  midi: number;
  cents: number;
  /** Its loop, in seconds. */
  loopStart: number;
  loopEnd: number;
}

export interface SampleSet {
  name: string;
  notes: SampleNote[];
  url(file: string): string;
}

type Loaded = { note: SampleNote; buffer: AudioBuffer }[];

const loads = new WeakMap<BaseAudioContext, Map<string, Promise<Loaded>>>();
/** Sets that have finished loading, by context: a voice made after that plays at once (an offline render schedules
 * its whole take as soon as the tiles are on, before any promise callback could run). */
const done = new WeakMap<BaseAudioContext, Map<string, Loaded>>();

/** Fetches and decodes a set for a context, once. */
export function loadSet(ctx: BaseAudioContext, set: SampleSet): Promise<Loaded> {
  let byName = loads.get(ctx);
  if (!byName) loads.set(ctx, (byName = new Map()));
  const sets = byName;
  let p = sets.get(set.name);
  if (!p) {
    p = Promise.all(
      set.notes.map(async (note) => {
        const res = await fetch(set.url(note.file));
        if (!res.ok) throw new Error(`sample ${note.file}: ${res.status}`);
        return { note, buffer: await ctx.decodeAudioData(await res.arrayBuffer()) };
      }),
    );
    p.then(
      (l) => {
        if (!done.has(ctx)) done.set(ctx, new Map());
        done.get(ctx)!.set(set.name, l);
      },
      // A failed load (offline without a saved copy, say) is tried again by the next voice made.
      () => sets.delete(set.name),
    );
    sets.set(set.name, p);
  }
  return p;
}

export interface SampledOptions {
  /** Seconds for a note to swell in, and to die away after it is let go. */
  rise: number;
  fall: number;
  /** The chance a note held longer than 0.35 s scoops up into its pitch from a semitone under. */
  scoop?: number;
  /** Output gain. */
  level: number;
}

/**
 * A voice on a recorded set. Softer notes are quieter and darker (a lowpass that opens with velocity), as a horn
 * played softly is; the loop keeps a held note going for as long as it is held.
 */
export function sampledVoice(ctx: BaseAudioContext, set: SampleSet, o: SampledOptions): ModelVoice {
  const output = new GainNode(ctx, { gain: o.level });
  let loaded: Loaded | null = done.get(ctx)?.get(set.name) ?? null;
  if (!loaded) loadSet(ctx, set).then(
    (l) => (loaded = l),
    (e) => console.error('sax samples failed to load', e),
  );
  return {
    output,
    note(t, midi, hold, vel) {
      if (!loaded) return;
      const { note, buffer } = loaded.reduce((a, b) => (Math.abs(b.note.midi - midi) < Math.abs(a.note.midi - midi) ? b : a));
      const detune = (midi - note.midi) * 100 - note.cents;
      const src = new AudioBufferSourceNode(ctx, { buffer, loop: true, loopStart: note.loopStart, loopEnd: note.loopEnd, detune });
      if (o.scoop && hold > 0.35 && Math.random() < o.scoop) {
        src.detune.setValueAtTime(detune - 100, t);
        src.detune.linearRampToValueAtTime(detune, t + 0.09);
      }
      const v = clamp(vel, 0, 1);
      const tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 1600 + 5000 * v * v, Q: 0.5 });
      const amp = new GainNode(ctx, { gain: 0 });
      src.connect(tone).connect(amp).connect(output);
      const peak = 0.45 + 0.55 * v;
      const release = t + Math.max(hold, o.rise);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(peak, t + o.rise);
      amp.gain.setValueAtTime(peak, release);
      amp.gain.setTargetAtTime(0, release, o.fall / 4);
      src.start(t);
      cleanupAt([src], release + o.fall * 1.5, [tone, amp]);
    },
  };
}
