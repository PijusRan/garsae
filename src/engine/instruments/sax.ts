// Sax loops: a saxophone layered up on a looper, as saxophonists who build tracks out of their own horn do (ridgeclub,
// for one: "running effects through my saxophone"). The horn and its pedals (an octave below, a shimmer hall) are a
// physical model (faust/dsp/sax.dsp); this is the player and the looper.
//
// Each chord is recorded as a loop two bars long: one long, swelling note per chord tone, coming in one after another,
// so the chord builds the way a looped chord does, from one horn. The loop plays round for as long as the chord lasts,
// every note swelling again in its place, and the voicing moves to the next chord by the smallest steps. The voicings
// leave the root to the bass and keep the colour: the third, fifth, seventh and ninth, in the tenor's middle. A tape
// echo, a little unsteady, sits behind it.
import { noteDensity } from '../evolution';
import { glide } from '../params';
import { chance, clamp, pick, rand, randInt } from '../random';
import { placeInRange } from '../theory';
import type { Core, Instrument, StepInfo } from '../types';
import { tileVoice } from '../models/host';

/** The looper's length, in 16ths: two bars. */
const LOOP = 32;
/** Sax loops voice deep, with their lowest note in here (A2 to G♯3): a tenor's bottom, close to a baritone. */
const LOW = 45;
const HIGH = 56;

/** One looped note: where in the loop it comes in, how long it is held, how hard it is played. */
interface Layer {
  offset: number;
  len: number;
  vel: number;
}

/** The chord's colour tones, rootless: third, fifth, seventh and ninth (the root comes back if two were the same). */
export function colourTones(s: StepInfo): number[] {
  const pcs = [...new Set([...s.chord.pcs.slice(1), (s.chord.rootPc + 2) % 12])];
  if (pcs.length < 4) pcs.push(s.chord.rootPc);
  return pcs;
}

/**
 * A close voicing of `pcs` with its lowest note from `low` to `high`: the one that moves least from `prev`, or with
 * none, the one with its lowest note nearest `low` + 3.
 */
export function leadVoicing(pcs: number[], prev: number[], low = LOW, high = HIGH): number[] {
  let best: number[] = [];
  let bestCost = Infinity;
  for (let base = low; base <= high; base++) {
    if (!pcs.includes(base % 12)) continue;
    const notes = pcs.map((pc) => placeInRange(pc, base)).sort((a, b) => a - b);
    const cost = prev.length
      ? notes.reduce((sum, m, i) => sum + Math.abs(m - (prev[i] ?? prev[prev.length - 1])), 0)
      : Math.abs(base - (low + 3));
    if (cost < bestCost) {
      bestCost = cost;
      best = notes;
    }
  }
  return best;
}

/**
 * How the loop's notes come in: the lowest at once, the next within a beat, so a chord is never one note for long;
 * then the others a beat or two apart. Each is held until just before it comes round again, across the loop's start:
 * the layers take their breaths at different moments, so the chord never drops out all at once.
 */
function recordLoop(count: number): Layer[] {
  const layers: Layer[] = [];
  let at = 0;
  for (let i = 0; i < count; i++) {
    layers.push({ offset: at, len: LOOP - randInt(2, 4), vel: rand(0.6, 0.9) });
    at += i === 0 ? pick([2, 4]) : pick([4, 6, 8]);
  }
  return layers;
}

/**
 * A tape echo from `input` into `out`, `beats` behind (setTempo keeps it there), its repeats darker and wavering a
 * little as tape does, and coming back off to one side (`pan`), as a mono pedal panned away from the horn does.
 */
export function tapeEcho(
  core: Core,
  input: AudioNode,
  out: AudioNode,
  o: { wet: number; feedback: number; beats: number; pan: number },
): { setTempo(bpm: number): void } {
  const { ctx } = core;
  const delay = new DelayNode(ctx, { maxDelayTime: 3, delayTime: (60 / core.bpm) * o.beats });
  const feedback = new GainNode(ctx, { gain: o.feedback });
  const loopLp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 1800, Q: 0.5 });
  const loopHp = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 250, Q: 0.5 });
  const wow = new OscillatorNode(ctx, { frequency: 0.37 });
  const wowDepth = new GainNode(ctx, { gain: 0.0025 });
  wow.connect(wowDepth).connect(delay.delayTime);
  wow.start();
  const wet = new GainNode(ctx, { gain: o.wet });
  const pan = new StereoPannerNode(ctx, { pan: o.pan });
  input.connect(delay).connect(loopLp).connect(loopHp).connect(feedback).connect(delay);
  loopHp.connect(wet).connect(pan).connect(out);
  return {
    setTempo(bpm) {
      glide(ctx, delay.delayTime, clamp((60 / bpm) * o.beats, 0.15, 2.4), 0.5);
    },
  };
}

export function createSaxLoops(core: Core): Instrument {
  const { ctx } = core;
  const out = new GainNode(ctx, { gain: 1 });
  // The octave pedal goes deep: leave the bass's octave to the bass.
  const hp = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 110, Q: 0.6 });
  hp.connect(out);
  const echo = tapeEcho(core, hp, out, { wet: 0.22, feedback: 0.38, beats: 1.5, pan: -0.5 });
  const horn = tileVoice(core, 'sax', hp);

  let layers: Layer[] = [];
  let voicing: number[] = [];
  /** Steps since the loop was last started (at a chord change), or -1 before the first one. */
  let since = -1;
  let chordEnd = 0;

  function newChord(s: StepInfo) {
    voicing = leadVoicing(colourTones(s), voicing);
    // Livelier settings now and then put the fifth an octave up on top: a fifth layer, above the rest.
    if (chance(0.35 * (noteDensity(s.evolution) - 0.6))) voicing = [...voicing, placeInRange(s.chord.pcs[2], voicing[voicing.length - 1] + 1)];
    if (layers.length !== voicing.length) layers = recordLoop(voicing.length);
    since = 0;
    chordEnd = s.time + s.barsLeftInChord * s.barDur;
  }

  return {
    output: out,
    setTempo: echo.setTempo,
    step(s) {
      if (s.stepInBar === 0 && (s.chordChanged || since < 0)) newChord(s);
      if (since < 0) return;
      // As the chord loop comes round, the player sometimes records the loop again, with its notes in new places.
      if (s.loopStarted && s.stepInBar === 0 && chance(0.15 + 0.4 * s.evolution)) layers = recordLoop(voicing.length);
      const pos = since % LOOP;
      since++;
      layers.forEach((layer, i) => {
        if (layer.offset !== pos || i >= voicing.length) return;
        // A note lets go by the chord change at the latest: its swell out then crosses the next chord's swell in.
        const hold = Math.min(layer.len * s.stepDur, chordEnd - s.time);
        if (hold < 0.6) return;
        horn.note(s.time + rand(0, 0.03), voicing[i], hold, clamp(layer.vel + rand(-0.08, 0.08), 0, 1));
      });
    },
    deactivate() {
      since = -1;
      voicing = [];
    },
  };
}
