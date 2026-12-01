// R&B: the slow, swung beat under a looped sax, as on ridgeclub's tracks (jazz over hip hop and R&B drums). A deep
// 808 kick that rings, a soft snare with a clap laid on it, a tight 808 hat and a cross-stick, chopped on a 12-bit
// sampler at 26 kHz. The genre's bus then low-passes the whole kit (drums/genres.ts): the filtered drums of R&B.
// Slots, in order: kick, snare, clap, hat, rim. Outputs: left, right, echo send.
import("stdfaust.lib");
dr = library("garsae_drums.lib");

// One slot per voice: its gate (a hit on each rise), velocity, and the pattern's tone and decay multipliers.
gate(k) = hslider("gate%k", 0, 0, 1, 1) : dr.hit;
vel(k) = hslider("vel%k", 0.8, 0, 1, 0.001);
tone(k) = hslider("tone%k", 1, 0.25, 4, 0.001);
decay(k) = hslider("decay%k", 1, 0.05, 4, 0.001);

process =
  (dr.kick808(47 * tone(0), 0.55 * decay(0), vel(0), gate(0)) : dr.place(0.5, 0)),
  (dr.snare(190 * tone(1), 0.16 * decay(1), 1.2, 0.7, vel(1), gate(1)) : dr.place(0.5, 1)),
  (dr.clap(0.9 * tone(2), 0.14 * decay(2), vel(2), gate(2)) : dr.place(0.47, 1)),
  (dr.hat808(0.95 * tone(3), 0.04 * decay(3), vel(3), gate(3)) : dr.place(0.6, 0)),
  (dr.crossstick(470 * tone(4), 0.07 * decay(4), vel(4), gate(4)) : dr.place(0.43, 0))
  :> dr.grit(12, 26040), dr.grit(12, 26040), _;
