// The other parts of a ridgeclub-style track, on the recorded tenor (samples/sax.ts): the looped chords and the
// line on top, each through the sax pedals (saxfx.ts). `trippy` false plays through only the plain stereo echo they
// had before (for the compare page). In "biting bullets" the sax plays clear changes (iv7, ♭VImaj7, i7 in G♯ minor) as a
// rhythm over the bass and drums, recorded live into a looper and built on as the song plays, and a melody that
// comes back round with the loop. These do the same over whatever chord loop is playing.
import { noteDensity } from '../evolution';
import { chance, clamp, pick, rand, weightedPick } from '../random';
import { chordInPentatonic, notesInRange, pentatonicNotes, placeInRange } from '../theory';
import type { Core, Instrument, StepInfo } from '../types';
import { tileVoice } from '../models/host';
import { colourTones, leadVoicing } from './sax';
import { PEDALS, saxPedals } from './saxfx';

/** A loop's length, in 16ths: two bars. */
const LOOP = 32;

/** A hit in a two-bar figure: where it falls and how long it is held, in 16ths. */
type Hit = [step: number, len: number];

// ---------------------------------------------------------------- sax chords

/**
 * Two-bar chord rhythms, the way a horn section's figure is looped: calm ones first (long notes on the downbeats),
 * livelier ones later (pushes, a stab and a held answer, a note on the "and").
 */
const CHORD_FIGURES: Hit[][] = [
  [[0, 28]],
  [[0, 14], [16, 14]],
  [[0, 14], [16, 6], [24, 6]],
  [[0, 6], [6, 8], [16, 6], [22, 8]],
  [[0, 10], [12, 2], [14, 2], [16, 10], [28, 3]],
  [[0, 3], [3, 11], [16, 3], [19, 11]],
  [[0, 6], [10, 4], [16, 6], [26, 4]],
];

/** A chord figure for this Evolution: calmer settings keep to the start of the list. */
function chordFigure(e: number): Hit[] {
  const reach = clamp(Math.round(2 + 5 * e), 2, CHORD_FIGURES.length);
  return pick(CHORD_FIGURES.slice(0, reach));
}

/**
 * Sax chords: the whole chord at once, played to a looped two-bar figure, so every change is heard clearly. The
 * root sits low under the colour tones (third, fifth, seventh, ninth), the voicing moving to the next chord by the
 * smallest steps. Quicker to speak and drier than the sax loops (models/bank.ts), with a short tape slap.
 */
export function createSaxChords(core: Core, trippy = true): Instrument {
  const { ctx } = core;
  const out = new GainNode(ctx, { gain: 1 });
  const hp = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 90, Q: 0.6 });
  hp.connect(out);
  const board = saxPedals(core, hp, out, trippy ? PEDALS.chords : null, { wet: 0.35, feedback: 0.45 });
  const horn = tileVoice(core, 'saxchords', hp);
  let figure: Hit[] = [];
  let voicing: number[] = [];
  let since = -1;
  let chordEnd = 0;

  function newChord(s: StepInfo) {
    // The colour tones from D3 to C♯4, over the low root.
    const colour = leadVoicing(colourTones(s), voicing.slice(1), 50, 61);
    voicing = [placeInRange(s.chord.rootPc, 44), ...colour];
    if (!figure.length) figure = chordFigure(s.evolution);
    since = 0;
    chordEnd = s.time + s.barsLeftInChord * s.barDur;
  }

  return {
    output: out,
    setTempo: board.setTempo,
    setEvolution: board.setEvolution,
    step(s) {
      if (s.stepInBar === 0 && (s.chordChanged || since < 0)) newChord(s);
      if (since < 0) return;
      // The player sometimes plays a new figure as the chord loop comes round.
      if (s.loopStarted && s.stepInBar === 0 && chance(0.2 + 0.4 * s.evolution)) figure = chordFigure(s.evolution);
      const pos = since % LOOP;
      since++;
      const hit = figure.find(([step]) => step === pos);
      if (!hit) return;
      const hold = Math.min(hit[1] * s.stepDur, chordEnd - s.time) * 0.92;
      if (hold < 0.12) return;
      // The first hit of the figure is the accent; the root a little under the rest.
      const vel = (pos === 0 ? 0.85 : 0.7) + rand(-0.05, 0.05);
      const at = s.time + rand(0, 0.015);
      voicing.forEach((m, i) => horn.note(at + i * 0.004, m, hold, clamp(i === 0 ? vel - 0.1 : vel, 0, 1)));
    },
    deactivate() {
      since = -1;
      voicing = [];
      figure = [];
    },
  };
}

// ---------------------------------------------------------------- sax lead

/**
 * Two-bar melody rhythms: a pickup into a long note, a run that settles, a held note answered by two short ones.
 * Sax lines breathe, so each ends with a rest before the loop comes round.
 */
const LEAD_RHYTHMS: Hit[][] = [
  [[0, 4], [4, 2], [6, 10], [18, 2], [20, 2], [22, 7]],
  [[2, 2], [4, 2], [6, 12], [20, 4], [24, 5]],
  [[0, 8], [8, 4], [12, 4], [16, 11]],
  [[4, 2], [6, 2], [8, 2], [10, 10], [22, 2], [24, 5]],
  [[0, 2], [2, 6], [10, 2], [12, 14]],
  [[6, 2], [8, 8], [18, 2], [20, 2], [22, 2], [24, 6]],
];

/** A motif: a rhythm, and how the line moves at each note, in steps of the minor pentatonic. */
interface Motif {
  hits: Hit[];
  moves: number[];
  /** Phrases played on it so far; it is retired after a few. */
  played: number;
}

function newMotif(): Motif {
  const hits = pick(LEAD_RHYTHMS);
  // An arch: up to a peak, then down. The first note is placed on a chord tone, so it does not move.
  const peak = 1 + Math.floor(rand(0, hits.length - 1));
  const moves = hits.map((_, i) => (i === 0 ? 0 : i <= peak ? weightedPick([1, 2, 0], [5, 2, 1]) : weightedPick([-1, -2, 0], [5, 2, 1])));
  return { hits, moves, played: 0 };
}

/** The same rhythm with its second half answered: the last moves turned the other way, ending lower. */
function answer(m: Motif): Motif {
  const half = Math.floor(m.moves.length / 2);
  return { ...m, moves: m.moves.map((mv, i) => (i < half ? mv : -Math.abs(mv) || -1)) };
}

/** The lead's register: B♭3 to F5, the tenor's singing range. */
const LEAD_LO = 58;
const LEAD_HI = 77;

/**
 * Sax lead: a melody on top that comes back round, as a looped line does. A two-bar motif (a rhythm and a contour)
 * is played over the chords, its notes fitted to each chord as it comes (long notes land on chord tones, short ones
 * move through the minor pentatonic); the next two bars answer it or rest. The motif stays for a few phrases, then a
 * new one is written. Most longer notes scoop up into pitch from a semitone under (models/bank.ts).
 */
export function createSaxLead(core: Core, trippy = true): Instrument {
  const { ctx } = core;
  const out = new GainNode(ctx, { gain: 1 });
  const hp = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 160, Q: 0.6 });
  hp.connect(out);
  const board = saxPedals(core, hp, out, trippy ? PEDALS.lead : null, { wet: 0.45, feedback: 0.55 });
  const horn = tileVoice(core, 'saxlead', hp);
  let motif: Motif | null = null;
  /** What is being played: the motif, its answer, or nothing (a rest), for the current two bars. */
  let phrase: Motif | null = null;
  let note = 0;
  let last = 67;

  /** The next note of the line: `move` pentatonic steps from the last, or for a long note the chord tone nearest. */
  function pitch(s: StepInfo, move: number, first: boolean, long: boolean): number {
    const pool = pentatonicNotes(s.root, LEAD_LO, LEAD_HI);
    const chordish = notesInRange([...chordInPentatonic(s.root, s.chord), ...s.chord.pcs.slice(1)], LEAD_LO, LEAD_HI);
    const nearest = (m: number, from: number[]) => from.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a), from[0]);
    if (first) return nearest(last, chordish.length ? chordish : pool);
    let idx = pool.indexOf(nearest(last, pool));
    idx = clamp(idx + move, 0, pool.length - 1);
    const m = pool[idx];
    // A long note rests on the harmony; a short one can pass through.
    return long && chordish.length ? nearest(m, chordish) : m;
  }

  return {
    output: out,
    setTempo: board.setTempo,
    setEvolution: board.setEvolution,
    step(s) {
      // Phrases fall in four-bar cycles of the song's bars, so they start where a phrase would.
      const barInCycle = s.bar % 4;
      if (s.stepInBar === 0) {
        if (barInCycle === 0) {
          if (!motif || motif.played >= 4 || (s.loopStarted && chance(0.15 + 0.4 * s.evolution))) motif = newMotif();
          motif.played++;
          phrase = motif;
          note = 0;
        } else if (barInCycle === 2) {
          // The answer, more often at livelier settings; otherwise two bars of rest.
          phrase = motif && chance(0.25 + 0.5 * (noteDensity(s.evolution) - 0.6)) ? answer(motif) : null;
          note = 0;
        }
      }
      if (!phrase) return;
      const pos = (barInCycle % 2) * 16 + s.stepInBar;
      const k = phrase.hits.findIndex(([step]) => step === pos);
      if (k < 0) return;
      const [, len] = phrase.hits[k];
      const long = len >= 6;
      last = pitch(s, phrase.moves[k], note === 0, long);
      note++;
      const accent = long ? rand(0.75, 0.95) : rand(0.6, 0.8);
      horn.note(s.time + rand(0, 0.02), last, len * s.stepDur * 0.95, accent);
    },
    deactivate() {
      phrase = null;
    },
  };
}
