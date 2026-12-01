// Sax loops: a tenor saxophone played softly into a looper and pedals, the way saxophonists like ridgeclub build
// their tracks out of their own horn. Six voices of the STK saxophone (Cook and Scavone's Synthesis ToolKit,
// Saxofony): breath pressure against a reed table (offset 0.7, slope 0.3) drives a conical bore, approximated by two
// delay lines either side of the mouthpiece with a gentle averaging lowpass at the open end. Every delay is worked out
// in samples from the sample rate, so it plays in tune at any rate. Blown soft (subtone): the breath swells in over
// a second, as a note recorded into a looper does, with breath noise and a vibrato that comes in late.
//
// The pedals come after the horn, on the sum of the voices:
//   oct   an octave-down pitch shifter (two crossfading delay taps), the dark, synthetic body under the horn
//   shim  how much of a shimmer reverb's tail is shifted an octave up and fed back into it, so held chords bloom
//   wet   the level of that reverb, a long, dark hall (zita-rev1)
import("stdfaust.lib");

N = 6;

oct = hslider("oct", 0.9, 0, 1, 0.001) : si.smooth(ba.tau2pole(0.05));
shim = hslider("shim", 0.5, 0, 0.6, 0.001) : si.smooth(ba.tau2pole(0.05));
wet = hslider("wet", 0.9, 0, 1, 0.001) : si.smooth(ba.tau2pole(0.05));

// STK's Saxofony. The bore's length is split at the blowing position (0.2 of the way along); the reflection at the
// open end is averaged (a one-zero lowpass, half a sample of delay) and inverted. The two delays carry one sample
// fewer than their share, as the feedback (~) adds one.
stkSax(freq, breath) = (core ~ (_, _)) : (!, !, _)
with {
  total = ma.SR / freq - 0.5 - 1;
  len0 = total * 0.8;
  len1 = total * 0.2;
  core(w0, w1) = n0, n1, out
  with {
    d0 = w0 : de.fdelay(4096, len0 - 1);
    d1 = w1 : de.fdelay(4096, max(0, len1 - 1));
    temp = -0.95 * (d0 + d0') * 0.5;
    out = temp - d1;
    diff = breath - out;
    reed = 0.7 + 0.3 * diff : max(-1) : min(1);
    n1 = temp;
    n0 = breath - diff * reed - temp;
  };
};

// The interpolated delays and the reed leave it sharp: measured, it sounds a period of `stretch` times
// the asked-for one, plus `extra` seconds. Ask for the note that comes out right.
stretch = 0.99944;
extra = -0.0000183;
tuned(f) = 1 / ((1 / f - extra) / stretch);

voice(i) = (stkSax(tuned(freq), blow) : fi.lowpass(2, 2700)) + hiss : *(swell * level)
with {
  freq = hslider("freq%i", 220, 40, 1200, 0.001);
  gate = hslider("gate%i", 0, 0, 1, 1);
  vel = hslider("vel%i", 0.8, 0, 1, 0.001);
  // The reed speaks from a pressure of about 0.57; soft playing sits just over it. Above it the model is about as
  // loud at any pressure, so how hard a note is played is in its level instead. The player keeps blowing until the
  // swell has died away: let the pressure fall with it and the reed stops speaking a tenth of a second after release.
  pressure = (swell > 0.001) : si.smooth(ba.tau2pole(0.04)) : *(0.6 + 0.1 * vel);
  level = 0.15 * (0.55 + 0.45 * vel);
  // The swell a player puts into a note they are looping: in over a second, out over most of one.
  swell = en.asr(1.0, 1, 0.9, gate) : si.smooth(ba.tau2pole(0.15));
  // The air around a subtone note, heard close to the mic.
  hiss = no.noise : fi.bandpass(2, 1500, 5000) : *(0.05);
  late = gate : si.smooth(ba.tau2pole(0.9));
  vibrato = os.osc(4.9 + 0.23 * i) * 0.025 * late * late;
  air = no.noise : fi.bandpass(1, 900, 3200) : *(0.18);
  blow = pressure * (1 + vibrato + air);
};

pan(i) = _ <: *(sqrt(1 - p)), *(sqrt(p)) with { p = 0.05 + 0.9 * i / (N - 1); };

// An octave pedal: a delay-line pitch shifter, a window of 70 ms crossfaded over 20 ms, darkened as a pedal's is.
octave = ef.transpose(ma.SR * 0.07 : int, ma.SR * 0.02 : int, -12) : fi.lowpass(2, 1400);

// A shimmer hall: the reverb's tail, shifted up an octave and thinned, goes back into it.
hall = re.zita_rev1_stereo(40, 180, 5000, 7, 5.5, 48000);
up = ef.transpose(ma.SR * 0.05 : int, ma.SR * 0.015 : int, 12) : fi.highpass(1, 400) : fi.lowpass(2, 6000);
shimmer(x) = ((+(x) <: hall) ~ (+ : *(0.5) : up : *(shim)));

// The horn with the octave under it, then into the hall: dry on its own sides, the hall at `wet`.
withLow(l, r) = l + low, r + low with { low = (l + r) * 0.5 : octave : *(oct); };
mixOut(a, b, w1, w2) = a + wet * w1, b + wet * w2;
pedals = withLow <: (_, _), (+ : *(0.5) : shimmer) : mixOut;

process = par(i, N, voice(i) : pan(i)) :> pedals;
