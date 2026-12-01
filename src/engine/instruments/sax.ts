// Baritone sax and tenor sax: a saxophone layered up on a looper, with a lot of delay, as saxophonists who build
// tracks out of their own horn do (ridgeclub, for one: "running effects through my saxophone"). The horns are
// recordings (samples/sax.ts, played by samples/sampler.ts); this is the player, the looper and the delay.
//
// Each chord is recorded as a loop two bars long: one long, swelling note per chord tone, coming in one after another,
// so the chord builds the way a looped chord does, from one horn. The loop plays round for as long as the chord lasts,
// every note swelling again in its place, and the voicing moves to the next chord by the smallest steps. The voicings
// leave the root to the bass and keep the colour: the third, fifth, seventh and ninth, low in each horn's range. A
// stereo tape echo, a little unsteady, repeats every note many times over, bouncing from side to side.
import { noteDensity } from '../evolution';
import { glide } from '../params';
import { chance, clamp, pick, rand, randInt } from '../random';
import { placeInRange } from '../theory';
import type { Core, Instrument, StepInfo } from '../types';
import { tileVoice } from '../models/host';

/** The looper's length, in 16ths: two bars. */
const LOOP = 32;
/** A voicing's lowest note falls in here by default (D3 to C♯4). */
const LOW = 50;
const HIGH = 61;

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
 * A lot of delay, as on a saxophonist's pedalboard: a stereo tape echo from `input` into `out`, `beats` behind
 * (setTempo keeps it there), its repeats bouncing left and right and getting darker and a little unsteady as tape
 * does. With feedback over 0.5 the repeats ring on for many beats, under the next notes.
 */
export function tapeEcho(
  core: Core,
  input: AudioNode,
  out: AudioNode,
  o: { wet: number; feedback: number; beats: number },
): { setTempo(bpm: number): void } {
  const { ctx } = core;
  const time = (bpm: number) => clamp((60 / bpm) * o.beats, 0.15, 2.4);
  const left = new DelayNode(ctx, { maxDelayTime: 3, delayTime: time(core.bpm) });
  const right = new DelayNode(ctx, { maxDelayTime: 3, delayTime: time(core.bpm) });
  const dark = (node: AudioNode) => {
    const lp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2400, Q: 0.5 });
    const hp = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 180, Q: 0.5 });
    node.connect(lp).connect(hp);
    return hp;
  };
  const fromLeft = dark(left);
  const fromRight = dark(right);
  // Left feeds right and right feeds left: each repeat comes from the other side.
  const toRight = new GainNode(ctx, { gain: o.feedback });
  const toLeft = new GainNode(ctx, { gain: o.feedback });
  fromLeft.connect(toRight).connect(right);
  fromRight.connect(toLeft).connect(left);
  input.connect(left);
  const wow = new OscillatorNode(ctx, { frequency: 0.37 });
  const wowDepth = new GainNode(ctx, { gain: 0.0025 });
  wow.connect(wowDepth);
  wowDepth.connect(left.delayTime);
  wowDepth.connect(right.delayTime);
  wow.start();
  const merge = new ChannelMergerNode(ctx, { numberOfInputs: 2 });
  fromLeft.connect(merge, 0, 0);
  fromRight.connect(merge, 0, 1);
  const wet = new GainNode(ctx, { gain: o.wet });
  merge.connect(wet).connect(out);
  return {
    setTempo(bpm) {
      glide(ctx, left.delayTime, time(bpm), 0.5);
      glide(ctx, right.delayTime, time(bpm), 0.5);
    },
  };
}

/** Where each horn's looped chords sit: their lowest note from `low` to `high`. */
const RANGES = { sax: [45, 56], saxtenor: [50, 61] } as const;

/** The looper on a horn: the baritone (the Baritone sax tile, 'sax') or the tenor ('saxtenor'). */
export function createSaxLoops(core: Core, model: 'sax' | 'saxtenor' = 'sax'): Instrument {
  const out = new GainNode(core.ctx, { gain: 1 });
  // Leave the bass's octave to the bass.
  const hp = new BiquadFilterNode(core.ctx, { type: 'highpass', frequency: 70, Q: 0.6 });
  hp.connect(out);
  const echo = tapeEcho(core, hp, out, { wet: 0.5, feedback: 0.6, beats: 0.75 });
  const horn = tileVoice(core, model, hp);
  const [low, high] = RANGES[model];

  let layers: Layer[] = [];
  let voicing: number[] = [];
  /** Steps since the loop was last started (at a chord change), or -1 before the first one. */
  let since = -1;
  let chordEnd = 0;

  function newChord(s: StepInfo) {
    voicing = leadVoicing(colourTones(s), voicing, low, high);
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
