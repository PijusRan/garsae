// The sax tiles' pedalboard, for the psychedelic, effects-soaked horn of players like ridgeclub ("running effects
// through my saxophone"): no gear list of his is public, so this is the board that sound is usually made on.
//   phaser         a four-stage phaser sweeping slowly, with feedback: the swirl of an MXR Phase 90
//   tape warble    a slow wow and a faint flutter on the pitch, as from a worn tape or a modulated delay
//   shimmer echo   a stereo tape echo bouncing side to side, each repeat also sent through an octave-up shifter, so
//                  the trail climbs and glistens as it fades
// Two more are shared by all the sax tiles, on the master (master.ts), each tile sending to them after its volume
// (`sends` in tiles.ts), as one convolver each costs a fifth of real time:
//   reverse verb   a backwards bloom: each note swells up again after it is played, out of nothing
//   hall           a long, dark hall underneath everything
// Evolution sets how far the swirl and the shimmer go. All plain Web Audio nodes.
import { glide } from '../params';
import { clamp } from '../random';
import type { Core } from '../types';

/**
 * The stereo tape echo: `beats` behind (setTempo keeps it there), its repeats bouncing left and right and getting
 * darker and a little unsteady as tape does. With feedback over 0.5 the repeats ring on for many beats. `shimmer`
 * sends each repeat through an octave-up shifter as well, so later repeats climb.
 */
export function tapeEcho(
  core: Core,
  input: AudioNode,
  out: AudioNode,
  o: { wet: number; feedback: number; beats: number; shimmer?: number },
): { setTempo(bpm: number): void; shimmer?: GainNode[] } {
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
  fromLeft.connect(new GainNode(ctx, { gain: o.feedback })).connect(right);
  fromRight.connect(new GainNode(ctx, { gain: o.feedback })).connect(left);
  const shimmer: GainNode[] = [];
  if (o.shimmer) {
    for (const [from, to] of [
      [fromLeft, right],
      [fromRight, left],
    ] as const) {
      const g = new GainNode(ctx, { gain: o.shimmer });
      octaveUp(ctx, from).connect(g).connect(to);
      shimmer.push(g);
    }
  }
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
    shimmer,
    setTempo(bpm) {
      glide(ctx, left.delayTime, time(bpm), 0.5);
      glide(ctx, right.delayTime, time(bpm), 0.5);
    },
  };
}

/**
 * Harmonics of the shifter's control waves, the ramp's smoothed by Lanczos factors: a ramp from few harmonics ripples
 * all along, and the ripple frequency-modulates the shifted sound (with 32, sidebands 8 dB down; with these, 23 dB).
 */
const HARMONICS = 256;
const sigma = (k: number) => {
  const x = (Math.PI * k) / (HARMONICS + 1);
  return Math.sin(x) / x;
};

/**
 * An octave-up pitch shifter, a pedal's delay-line kind: two taps whose delay falls from WINDOW to nothing at one
 * second per second (so they play back twice as fast) and jumps back, half a cycle apart, each faded by a half-sine
 * that is silent at its jump. The ramps and fades are periodic waves of the same frequency started together, so they
 * stay in step.
 */
function octaveUp(ctx: BaseAudioContext, input: AudioNode): AudioNode {
  // 0.1 s: a shorter window flutters (its sidebands, the window's rate either side, are heard as a buzz).
  const WINDOW = 0.1;
  const rate = 1 / WINDOW;
  const out = new GainNode(ctx, { gain: 1 });
  const start = ctx.currentTime;
  for (const shift of [0, 1]) {
    // A ramp from -1 up to 1 over each cycle, jumping at its start: -(2/π) Σ sin(2πkp)/k, shifted half a cycle for
    // the second tap (each harmonic k by kπ).
    const real = new Float32Array(HARMONICS + 1);
    const imag = new Float32Array(HARMONICS + 1);
    const fadeReal = new Float32Array(HARMONICS + 1);
    const fadeImag = new Float32Array(HARMONICS + 1);
    for (let k = 1; k <= HARMONICS; k++) {
      const sign = shift && k % 2 ? -1 : 1;
      imag[k] = (sigma(k) * sign * -2) / (Math.PI * k);
      // The half-sine sin(πp): 2/π - (4/π) Σ cos(2πkp)/(4k² - 1); its constant goes on the gain itself.
      fadeReal[k] = (sign * -4) / (Math.PI * (4 * k * k - 1));
    }
    const ramp = new OscillatorNode(ctx, {
      frequency: rate,
      periodicWave: new PeriodicWave(ctx, { real, imag, disableNormalization: true }),
    });
    const fade = new OscillatorNode(ctx, {
      frequency: rate,
      periodicWave: new PeriodicWave(ctx, { real: fadeReal, imag: fadeImag, disableNormalization: true }),
    });
    const tap = new DelayNode(ctx, { maxDelayTime: WINDOW * 2, delayTime: WINDOW / 2 });
    const depth = new GainNode(ctx, { gain: -WINDOW / 2 });
    ramp.connect(depth).connect(tap.delayTime);
    const gain = new GainNode(ctx, { gain: 2 / Math.PI });
    fade.connect(gain.gain);
    input.connect(tap).connect(gain).connect(out);
    ramp.start(start);
    fade.start(start);
  }
  return out;
}

/** A four-stage phaser: allpasses swept together by a slow LFO between about 300 Hz and 1.7 kHz, with feedback. */
function phaser(ctx: BaseAudioContext, input: AudioNode, out: AudioNode, rate: number, mix: number) {
  const stages = [0, 1, 2, 3].map(() => new BiquadFilterNode(ctx, { type: 'allpass', frequency: 800, Q: 0.7 }));
  const lfo = new OscillatorNode(ctx, { type: 'triangle', frequency: rate });
  const depth = new GainNode(ctx, { gain: 700 });
  lfo.connect(depth);
  for (const s of stages) depth.connect(s.frequency);
  lfo.start();
  const head = new GainNode(ctx, { gain: 1 });
  input.connect(head);
  let node: AudioNode = head;
  for (const s of stages) node = node.connect(s);
  // Feedback deepens the notches; a short delay keeps the loop legal.
  const back = new GainNode(ctx, { gain: 0.45 });
  node.connect(new DelayNode(ctx, { delayTime: 0.001 })).connect(back).connect(head);
  const wet = new GainNode(ctx, { gain: mix });
  node.connect(wet).connect(out);
  input.connect(new GainNode(ctx, { gain: 1 - mix * 0.5 })).connect(out);
  return { depth, wet };
}

/** A slow wow and a faint flutter on the pitch: a modulated delay, wet only. */
function warble(ctx: BaseAudioContext, input: AudioNode, amount: number): AudioNode {
  const d = new DelayNode(ctx, { maxDelayTime: 0.05, delayTime: 0.012 });
  for (const [hz, sec] of [
    [0.43, 0.0016 * amount],
    [5.7, 0.00012 * amount],
  ]) {
    const lfo = new OscillatorNode(ctx, { frequency: hz });
    lfo.connect(new GainNode(ctx, { gain: sec })).connect(d.delayTime);
    lfo.start();
  }
  input.connect(d);
  return d;
}

export interface Pedals {
  /** The phaser's sweep rate (Hz) and how much of it is heard. */
  phaser: { rate: number; mix: number };
  /** How strong the tape warble is (1 about ±6 cents of wow). */
  warble: number;
  echo: { wet: number; feedback: number; beats: number; shimmer: number };
}

/** The pedal settings each sax tile plays through. Deeper, slower swirl for the pads; more shimmer on the lead. */
export const PEDALS: Record<'baritone' | 'tenor' | 'chords' | 'lead', Pedals> = {
  baritone: {
    phaser: { rate: 0.09, mix: 0.45 },
    warble: 1,
    echo: { wet: 0.5, feedback: 0.55, beats: 0.75, shimmer: 0.25 },
  },
  tenor: {
    phaser: { rate: 0.13, mix: 0.5 },
    warble: 1,
    echo: { wet: 0.5, feedback: 0.55, beats: 0.75, shimmer: 0.35 },
  },
  chords: {
    phaser: { rate: 0.2, mix: 0.55 },
    warble: 0.7,
    echo: { wet: 0.35, feedback: 0.45, beats: 0.75, shimmer: 0.15 },
  },
  lead: {
    phaser: { rate: 0.11, mix: 0.3 },
    warble: 0.8,
    echo: { wet: 0.45, feedback: 0.5, beats: 0.75, shimmer: 0.4 },
  },
};

export interface Board {
  setTempo(bpm: number): void;
  setEvolution?(e: number): void;
}

/**
 * The sax from `input` through the pedals into `out`. With no `pedals`, only the plain stereo echo the tiles had
 * before (kept for the compare page): `plain` sets its wet level and feedback.
 */
export function saxPedals(core: Core, input: AudioNode, out: AudioNode, pedals: Pedals | null, plain = { wet: 0.5, feedback: 0.6 }): Board {
  const { ctx } = core;
  if (!pedals) return tapeEcho(core, input, out, { ...plain, beats: 0.75 });
  const swirled = new GainNode(ctx, { gain: 1 });
  const ph = phaser(ctx, input, swirled, pedals.phaser.rate, pedals.phaser.mix);
  const horn = warble(ctx, swirled, pedals.warble);
  horn.connect(out);
  const echo = tapeEcho(core, horn, out, pedals.echo);
  return {
    setTempo: echo.setTempo,
    // Calm settings keep the swirl shallow and the trail barely climbing; livelier ones sweep wide and shimmer.
    setEvolution(e) {
      const amount = 0.5 + 0.8 * e;
      glide(ctx, ph.depth.gain, 700 * Math.min(1, amount), 1.5);
      glide(ctx, ph.wet.gain, pedals.phaser.mix * amount, 1.5);
      for (const g of echo.shimmer ?? []) glide(ctx, g.gain, pedals.echo.shimmer * amount, 1.5);
    },
  };
}
