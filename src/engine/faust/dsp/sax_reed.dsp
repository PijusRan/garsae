// The sax loops as first shipped, kept for the compare page (round 9): six voices of the STK reed-driven saxophone
// in sax_reed.lib, through a pitch-shifting octave pedal and a nearly frozen shimmer hall. It was called an accordion:
// its harmonics stay about as strong as the fundamental up to 2.7 kHz, and it can jump a register at middle pressures.
sx = library("sax_reed.lib");

process = sx.sax(6, 1.0, 0.9, 0.9, 0.5, 0.9, 0.9, 2700);
