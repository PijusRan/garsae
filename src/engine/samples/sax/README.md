# Saxophone recordings

The sax tiles play these. Every other sound in Garsæ is synthesized.

| Files | Source | Licence |
| --- | --- | --- |
| `bari_*.flac` | [Bear Sax](https://github.com/sfzinstruments/karoryfer.bear-sax) by Karoryfer Samples: a 1926 Conn baritone saxophone, its soft looped sustains (`*_looped_p.wav`) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `tenor_*.flac` | [MTG Solo Sax](https://github.com/sfzinstruments/MTG.SoloSax) by the Music Technology Group (Universitat Pompeu Fabra), from [freesound.org](https://freesound.org/people/MTG/), its soft tenor notes (`ten_p_*.flac`, round robin 1) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

How they were changed: one note every three semitones, decoded to mono 32 kHz; each note's pitch measured (stored as `cents` in `../sax.ts`, so it plays in tune); a loop chosen where the waveform at its end matches its start (the baritone's within its own loop), its join crossfaded so it plays seamlessly, and the file cut at the loop's end; each note's loop set to the same level; saved as 16-bit FLAC.
