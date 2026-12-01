// Sax loops and sax chords: six voices of the saxophone in sax.lib, for chords. By default as the sax loops play it,
// each note swelling in over a second and out over most of one, through the octave pedal and a nearly frozen shimmer
// hall; the sax chords set their own, quicker and drier (models/bank.ts).
sx = library("sax.lib");

process = sx.sax(6, 1.0, 0.9, 0.9, 0.5, 0.9, 0.9, 2700);
