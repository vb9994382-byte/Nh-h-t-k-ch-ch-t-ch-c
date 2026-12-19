# Audio test report

Procedural WebAudio, rendered offline (44.1 kHz, default volumes music 0.5 / sfx 0.8, through full master chain). Not auditioned by a human ear.

| item | peak | RMS |
|---|---|---|
| sfx click | 0.168 | 0.0028 |
| sfx tap_paper | 0.281 | 0.0043 |
| sfx ink_splash | 0.293 | 0.0137 |
| sfx curtain | 0.259 | 0.0101 |
| sfx ready_chime | 0.439 | 0.0249 |
| sfx reveal_chime | 0.499 | 0.0435 |
| sfx timer_tick | 0.107 | 0.0012 |
| sfx vote_submit | 0.188 | 0.0086 |
| sfx countdown_tick | 0.239 | 0.0069 |
| sfx countdown_go | 0.412 | 0.0296 |
| sfx elimination_hit | 0.473 | 0.0630 |
| sfx glitch | 0.399 | 0.0118 |
| sfx error | 0.367 | 0.0138 |
| sfx victory_innocent | 0.603 | 0.0743 |
| sfx victory_spy | 0.654 | 0.0821 |
| sfx victory_outcast | 0.593 | 0.0672 |
| sfx spy_laugh | 0.278 | 0.0130 |
| music menu | 0.071 | 0.0211 |
| music setup | 0.055 | 0.0169 |
| music discussion | 0.066 | 0.0158 |

Max bed RMS 0.0211; min sfx peak 0.107. Master chain: compressor + limiter + tanh soft clip (hard ceiling 0.95).
Behaviour tests: all passed (see tests/audio-test.js).
