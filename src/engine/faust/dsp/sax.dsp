// Sax loops and sax chords: six voices of the subtone saxophone in sax.lib, for chords. By default as the sax loops
// play it: each note swelling in over a second and out over a little more, a clean octave under it, and a long, dark
// hall with only a touch of shimmer, so it stays a horn rather than an organ. The sax chords set their own, quicker
// and drier (models/bank.ts).
sx = library("sax.lib");

process = sx.sax(6, 1.0, 1.1, 0.45, 0.12, 0.75, 0.9, 4000);
