# CONTRACTS.md — SÂN KHẤU KỊCH CHẾT CHÓC (THE DEADLY PERFORMANCE)

This file is LAW for every worker Claude. If you need a change, do NOT change the contract:
report it in your final message. The integrator (lead) decides.

Spec: `/mnt/user-data/attachments/2d9e4e2d-2edf-555c-b2c1-56698a40e024/0be1deab-Claude_Game_Logic_and_Animation_Spec.txt`
Art references (look at them, do NOT copy pixels; draw original SVG):
- `/mnt/user-data/attachments/2d9e4e2d-2edf-555c-b2c1-56698a40e024/9a68a2de-image.png` (main menu)
- `/mnt/user-data/attachments/2d9e4e2d-2edf-555c-b2c1-56698a40e024/0d21772b-image.png` (9-step storyboard)

## 0. Scope of this round (V1-a: "START flow")
Build: menu → ink transition → faction setup → names → private handoff → discussion → secret voting
→ elimination → win check → ending (3 variants) → rematch / back to menu.
DEFERRED (do not build yet): the SETTINGS screen and the ROUNDS/CONTINUE ("MÀN CHƠI") screen.
The menu still shows both buttons but they are visually disabled with a "Sắp có" badge; tapping shows
`SKCC.App.toast(SKCC.t('common.comingSoon'))`. All settings values come from `SKCC.Storage.getSettings()`
(defaults in `SKCC.Config.DEFAULT_SETTINGS`), so the future Settings screen only has to edit them.
Persistence of the game is implemented in Storage/Game, but resume-from-menu is NOT offered yet
(do not claim resume works). A refresh returns to the menu.

UI language: Vietnamese (with correct diacritics). English only for the subtitle "THE DEADLY PERFORMANCE"
and the slogan "Everyone wears a mask. No one knows the truth." Round label = "Màn N".

## 1. Technical rules
- Plain `<script>` files, each an IIFE attaching to `window.SKCC`. NO ES modules, NO frameworks, NO build step.
  Must work from `file://` and GitHub Pages.
- No raster/audio asset files. All art = inline SVG + CSS. All audio = synthesized with WebAudio.
  (So there are no 404 paths.) Only external resource allowed: the Google Fonts `<link>` in index.html (must degrade gracefully).
- Landscape-first. Design baseline 16:9 (e.g. 844x390 .. 932x430 phones, also 1280x720). Never stretch art:
  use `preserveAspectRatio="xMidYMid meet"`.
- Use CSS unit `var(--u)` (1% of the 16:9-fitted height) for sizing so layouts scale. Touch targets >= 44px.
- Do not write to files you do not own. Do not `console.log` private words/factions/votes.
- Respect reduced motion: `SKCC.Anim.isReducedMotion()` (JS) and `@media (prefers-reduced-motion: reduce)` (CSS).
- Everything must be testable headless with Playwright (`require('playwright')`, `chromium.launch()`; do not install anything).
  Serve with `python3 -m http.server <your port>` from the project root, or open via file://.
- Node tests: modules must also load in Node: `globalThis.window = globalThis;` then `require('./js/x.js')`.
  Never touch `document`/`localStorage` at load time without guards.

## 2. Script load order (index.html, fixed)
config.js, strings.js, storage.js, words.js (+ data/word-pairs-data.js before it), rules.js, roles.js, voting.js,
game.js, audio.js, art.js, animations.js, screens-setup.js, screens-play.js, app.js

CSS order: style.css, css/art.css, css/animations.css, css/screens-setup.css, css/screens-play.css

## 3. File ownership
| Owner | Files |
|---|---|
| LEAD | index.html, style.css, app.js, config.js, strings.js, CONTRACTS.md |
| W1 Core+Data | js/rules.js, roles.js, voting.js, game.js, words.js, storage.js, data/word-pairs.json, data/word-pairs-data.js, tools/sync-words.js, tests/run-tests.js |
| W2 Audio | js/audio.js, tests/audio-*.js |
| W3 Art+Anim | js/art.js, js/animations.js, css/art.css, css/animations.css, tests/art-gallery.html |
| W4 UI-A | js/screens-setup.js, css/screens-setup.css (screens: menu, factions, names, handoff) |
| W5 UI-B | js/screens-play.js, css/screens-play.css (screens: discussion, vote, elimination, ending) |

Files currently containing `__stub` are placeholders from LEAD: the owner REPLACES them completely.
Until another worker's module is real, develop against your own throwaway mock under `tests/mocks/` (never shipped).

## 4. Config (LEAD, `SKCC.Config`) — read-only for everyone
`DEFAULT_SETTINGS`, `DEFAULT_DISTRIBUTION`, `MIN_PLAYERS=3`, `MAX_PLAYERS=10`, `NAME_MAX_LENGTH=12`, `SCREEN_MUSIC`, `RULE_CONFIG`
(see config.js; every unresolved rule lives ONLY in `RULE_CONFIG`). `SKCC.t(key, vars)` for strings, `SKCC.Strings.add({...})` to register your own keys
(namespace them: `menu.*`, `setup.*`, `handoff.*`, `play.*`, `vote.*`, `elim.*`, `end.*`).

## 5. Data model (W1; internal — UI must NOT read it directly)
```
Player { id:'p1'.., name, seat:0..9, role:'innocent'|'spy'|'outcast', word:string|null, alive:boolean, eliminatedRound:number|null }
State  { version:1, phase:'setup'|'handoff'|'discussion'|'voting'|'elimination'|'ended', round:number,
         players:Player[], pair:{id,difficulty,innocentWord,spyWord}, settings:{...snapshot}, handoffIndex:number,
         vote:{ queue:string[], done:string[], ballots:{[voterId]:targetId}, candidates:string[]|null, runoff:number },
         lastElimination:{playerId,round}|null, winner:null|'innocent'|'spy'|'outcast', winReason:string|null, history:[] }
```
Ballots (who voted for whom) are never exposed by any getter. Faction/word of a player are exposed only through the guarded getters below.

## 6. Core API (W1) — `SKCC.Words`, `SKCC.Storage`, `SKCC.Game`

### Storage (`localStorage`, prefix `skcc.v1.`, every access in try/catch, in-memory fallback, corrupted JSON → defaults)
`get(key,def)`, `set(key,val)`, `remove(key)`, `getSettings()` (merged over DEFAULT_SETTINGS, validated/clamped),
`setSettings(partial)`, `getUsedPairs()` → `{easy:[ids],medium:[],hard:[]}`, `addUsedPair(difficulty,id)`, `resetUsedPairs(difficulty?)`,
`saveGame(state)`, `loadGame()` → state|null (validated; invalid → null and cleared), `clearGame()`, `getHistory()`, `addHistory(entry)`, `resetAll()`.

### Words
`Words.load()` → Promise (fetch `data/word-pairs.json`; on failure use `window.SKCC_WORDPAIRS`; never rejects, resolves `{ok}`),
`Words.drawPair(difficulty)` → `{ok:true,pair:{id,difficulty,a,b}}` | `{ok:false,error:'WORDS_EXHAUSTED',difficulty}`. Never repeats a used pair.
Random side: which of a/b is the Innocent word is random per game. `Words.resetUsed(difficulty)`, `Words.remaining(difficulty)`.
JSON: `{"version":1,"pairs":[{"id":"e001","difficulty":"easy","a":"Đại dương","b":"Biển"}]}`; >= 40 Vietnamese pairs per difficulty, related but distinguishable,
no ambiguous duplicates. `data/word-pairs-data.js` = `window.SKCC_WORDPAIRS = {...same JSON...}` generated by `tools/sync-words.js`.

### Game
Setup helpers:
- `Game.defaultCounts(total)` → `{innocent,spy,outcast}` from DEFAULT_DISTRIBUTION.
- `Game.validateCounts(counts)` → `{ok:boolean, total:number, errors:[{code,message}]}`; codes: `TOO_FEW`,`TOO_MANY`,`NEGATIVE`,`NOT_INTEGER`,`NO_SPY`,`NO_INNOCENT`. `message` is Vietnamese, shown to players.
- `Game.validateNames(names[])` → `{ok, errors:[{index,code,message}]}`; codes `EMPTY`,`TOO_LONG`,`DUPLICATE` (trim, collapse spaces, case/diacritic-insensitive compare).
- `Game.newGame({counts, names})` → `{ok:true}` | `{ok:false,error:'INVALID'|'WORDS_EXHAUSTED', details}`. Reads difficulty etc. from Storage settings. Assigns roles+words (Fisher-Yates), marks pair used, phase='handoff', saves.
- `Game.rematch()` → same as newGame with the same names/counts, new roles, new pair, round=1.
- `Game.abandon()` → clears saved game, resets in-memory state.
Handoff (privacy-guarded):
- `Game.getHandoffPlayer()` → `{id,name,index,total}` | `null` when everyone has seen their word.
- `Game.getPrivateInfo(playerId)` → `{hasWord:boolean, word:string|null}`; returns `null` unless phase==='handoff' AND playerId is the current handoff player AND not yet advanced.
- `Game.advanceHandoff()` → next `{id,name,index,total}` | `null` (done). Calling it twice quickly must not skip a player (idempotent guard via `playerId` arg: `advanceHandoff(playerId)`).
- `Game.startRound()` → phase='discussion' (round 1 starts here; later rounds via `proceedAfterElimination`).
Round / discussion:
- `Game.getPublicPlayers()` → `[{id,name,seat,alive}]` (NO role/word, ever, until ended).
- `Game.getRoundInfo()` → `{round, phase, alive:[{id,name,seat}], speakingOrder:[playerId], settings:{discussionTimer,randomizeSpeakingOrder}}` (order re-shuffled each round if enabled, stable within the round).
- `Game.getEliminatedFraction()` → 0..1 (for stage darkness).
Voting:
- `Game.beginVoting()` → phase='voting'; returns `{queue:[ids]}` (alive players only).
- `Game.getCurrentVoter()` → `{id,name,index,total}` | `null`.
- `Game.getVoteTargets(voterId)` → `[{id,name,seat}]`: alive candidates (during a runoff only the tied players), excluding self unless `RULE_CONFIG.allowSelfVote`.
- `Game.castVote(voterId, targetId)` → `{ok:true,done:boolean}` | `{ok:false,error}`. Rejects: not current voter, eliminated voter, already voted, invalid target, wrong phase. Idempotent against double taps.
- `Game.resolveVotes()` (only when `done`) → one of
  `{status:'eliminated', playerId, tally:{[playerId]:count}}`,
  `{status:'tie', tiedIds:[...], runoff:n}` (phase stays 'voting', a fresh vote queue over all alive voters starts; targets limited to tied players),
  `{status:'no_elimination', tally}` (tie persisted after `maxRunoffs`; per `RULE_CONFIG.tie.afterMaxRunoffs`; NEVER an arbitrary elimination).
  `tally` has counts only, never who voted for whom. Elimination is applied here, win condition evaluated here, phase → 'elimination' (or 'ended').
Elimination / win:
- `Game.getEliminationInfo()` → `{id,name,round,role:null|'innocent'|'spy'|'outcast', noElimination:boolean}`; `role` is non-null ONLY if settings.roleRevealMode==='immediate' or phase==='ended'.
- `Game.proceedAfterElimination()` → `{next:'ending'}` | `{next:'discussion'}` (round++ and phase='discussion' in the latter).
- `Game.getEndingData()` → `{winner, reason, round, players:[{id,name,seat,role,alive}]}`; returns `null` unless phase==='ended'.
- `Game.getPhase()`, `Game.hasSavedGame()`.
Rules/roles/voting internals: `SKCC.Rules.evaluateWin(players)` → `{ended:boolean, winner, reason}` (pure; all assumptions read from `Config.RULE_CONFIG.win`), `SKCC.Roles.assign(counts, names, pair)`, `SKCC.Voting.tally(ballots, candidates)` → `{counts, top:[ids]}`. Pure functions, unit-tested in Node.

## 7. Win logic (designer-confirmed 2026-12-19; flags in `RULE_CONFIG.win`, documented in rules.js header)
S=alive spies, O=alive outcasts, I=alive innocents, N=alive total. Evaluated after every elimination:
- SPY wins: N==2 and S>=1; or exactly 1 Spy + 1 Outcast + 1 Innocent alive (`spyWinsWithOutcastAndInnocent`).
- S==0 and O==0: INNOCENT wins.
- S==0 and O>=1: the game CONTINUES (`innocentNeedsNoOutcast`). Outcast eliminated -> INNOCENT wins. Only 1 Innocent + Outcast left (or no Innocent left) -> OUTCAST wins.
- N<2: last survivor's faction wins. Outcast has no special action.
- `validateCounts` rejects distributions that would end the game immediately (`ALREADY_WON`, e.g. 1 Innocent + 1 Spy + 1 Outcast).
Open assumption: the S+O+I Spy win is immediate (not after one more vote).
Unresolved & OFF: `spyGuess.enabled=false` (no guess UI at all), `roleRevealMode` default `hidden_until_end`.
Ties: runoff among tied players (max `tie.maxRunoffs`=2) then `no_elimination`.

## 8. Audio API (W2) — `SKCC.Audio` (fully synthesized; all calls safe no-ops before unlock or if WebAudio is missing; never throws)
- `init(settings)`, `unlock()` (called by App on first user gesture; creates/resumes the AudioContext; any `music()` requested before unlock is remembered and starts at unlock),
  `suspend()`, `resume()` (tab hidden/visible).
- `music(name, {fadeMs=1200})`: names `'menu'|'setup'|'discussion'`, `null` = fade out. Same name twice = no-op. Crossfade; never two loops of the same bed at once.
  menu: low drone + room tone + sparse detuned music-box/piano; setup: softer/lower; discussion: tense minimal dark ambient (keep quiet so players can talk).
- `sfx(name)`: `click, tap_paper, ink_splash, curtain, ready_chime, reveal_chime, timer_tick, vote_submit, countdown_tick, countdown_go, elimination_hit, glitch, error, victory_innocent, victory_spy, victory_outcast, spy_laugh`.
  Unknown name = silent no-op. Same sfx retriggered within 60 ms is dropped (no stacking).
  `vote_submit` must be identical regardless of the vote. Victory stings: innocent = solemn resolve, spy = dissonant rise + glitch (+ laugh via `spy_laugh`), outcast = sparse music-box motif + transformation sting.
- `setVolumes({music,sfx,muted})` (0..1; persists via `Storage.setSettings`), `getVolumes()`, `setMuted(bool)`, `toggleMute()`.
- `stopAll(fadeMs)`.
- `_debug()` → `{unlocked, musicName, activeMusicNodes, activeSfx}` (for tests).
Who plays what: App plays `click` for any button press (UI must not). Anim plays the sfx tied to its own animations (ink_splash, curtain, reveal_chime on paperReveal, elimination_hit, countdown_*, victory_*, spy_laugh, glitch). UI plays only: `ready_chime` (READY pressed), `vote_submit`, `timer_tick` (last 5 s only), `error`.

## 9. Art API (W3) — `SKCC.Art` (returns SVG/HTML strings; no DOM access at load)
Style: oversized theatrical-mask faces, compact dark outfits, thick rough hand-drawn black outlines (use SVG turbulence/displacement filter for the wobble, defined once via `Art.defs()` that App injects into `#svg-defs`), black/white/gray + selective blood red ONLY.
- `mask(kind, {expression?})` viewBox `0 0 200 240`; `character(kind, {variant=0})` viewBox `0 0 200 320`.
  kinds: `'innocent'` (cheerful smiling comedy mask, no blood), `'spy'` (smiling mask + red blood marks), `'outcast'` (sad tragedy mask), `'neutral'` (plain white mask, neutral/blank — used in all in-play screens so factions never leak). `variant` 0..9 only affects `neutral`: hair shape + a gray/dark outfit accent (NO red) so 10 players are distinguishable. The same face shapes/proportions/line style everywhere.
- `emptyChair()` viewBox `0 0 200 320`. `inkSplash(seed)` SVG. `theater({darkness=0..3})` → HTML for the standard stage background (dark curtains, spotlight, floor, audience silhouettes at bottom); first child of a `.screen`.
  Classes available to UI: `.theater`, `.char` (wrapper; height set by parent, width auto via aspect-ratio 5/8), `.char.idle` (breathing/bobbing; set CSS var `--d` for stagger), `.char.dead`, `.mask`.
- art.css may restyle `.btn`, `.paper`, `.toast` (class names and minimum sizes in style.css must be kept).

## 10. Animation API (W3) — `SKCC.Anim` (all return Promises; never reject; each has a reduced-motion fallback of <= 200 ms fade; each skips cleanly if an element is missing; overlays live in `#fx-layer` and are removed afterwards)
- `isReducedMotion()`
- `inkWipe(onCovered)` black ink spreads over the screen (<= 900 ms to cover), calls `onCovered()` (may return a Promise) when fully covered, then reveals; plays `ink_splash`.
- `curtainsClose()` / `curtainsOpen()` (<= 700 ms each), plays `curtain`.
- `spotlight(el, {ms})`, `shake(el)`, `flash(color)`.
- `paperReveal(el)` card/paper reveal with short spotlight (plays `reveal_chime`), `paperWipe(el)` clean wipe that leaves `el` EMPTY (`textContent=''`) when done.
- `eliminate(playerEl, {role})` brief shake + mask glitch/distortion + red ink burst, then leaves a readable state; if `role` is non-null the mask swaps to that role's mask; plays `elimination_hit`. Then `emptyChair(playerEl)` converts the slot into an empty chair.
- `ending(type, container, data)` type `'innocent'|'spy'|'outcast'`, `data={players:[{id,name,seat,role,alive}]}`: renders the visual sequence inside `container` and resolves when finished (<= 6 s). innocent = countdown 3-2-1 + white flash/ink burst + Innocent lineup; spy = white pause/countdown, glitch, red ink spreads, Spy masks appear + `spy_laugh`; outcast = repeated smiling faces then the Outcast mask transforms into a disturbing grin. Plays matching `victory_*` stings. UI-B adds text/buttons after it resolves.
- `countdown(el, n, {onTick})`.

## 11. App / Screens API (LEAD) — `SKCC.App`, `SKCC.Screens`
`SKCC.Screens.register(id, { mount(root, params), unmount() })`. `mount` builds DOM into `root` (the `#screen-root` element, already empty). `unmount` clears timers/listeners.
`SKCC.App.go(id, params, {transition:'none'|'ink'|'curtain'})` (re-entrancy locked; resolves when finished), `SKCC.App.toast(msg)`.
Music per screen is automatic (`Config.SCREEN_MUSIC`). Debounce your own buttons: disable on press until the action completes.
Screen ids and flow:
`menu` →(ink) `factions` →(none) `names` →(curtain) `handoff` →(curtain) `discussion` →(none) `vote` →(ink) `elimination` →(curtain) `discussion` (next round) or →(ink) `ending` →(ink) `menu` / `handoff` (rematch).
Owners: menu,factions,names,handoff = W4. discussion,vote,elimination,ending = W5.
Each screen starts with `root.innerHTML = Art.theater({darkness})`-based layout plus its own `.screen` content. Never leave private info in the DOM after hiding it; clear with `textContent=''` and re-render.
Handoff UX (W4): "Tên: <name>" + "Sẵn sàng chưa?" + READY → word on a paper card (spotlight) or neutral "Không có từ nào được giao" for outcast → OK → `Anim.paperWipe` → DOM cleared → next player's READY screen. Never show role/faction names. If the document becomes hidden while a word is visible, clear it and show READY again.

## 12. CSS contract (LEAD style.css)
Tokens: `--ink --paper --paper-dark --white --gray-1..4 --blood --blood-bright --font-display --font-body --u --safe-*`. Classes: `.screen` (absolute fill + safe-area padding),
`.btn`, `.btn--primary`, `.btn--small`, `.btn[disabled]`, `.paper`, `.row`, `.col`, `.center`, `.sr-only`, `.hidden`, `.badge`, `.toast`. Orientation overlay and zoom/selection blocking are handled globally by LEAD.

## 13. Final report format (each worker, <= 200 words)
1) files written, 2) public API implemented vs contract (list any deviation — there should be none), 3) how you tested + result, 4) open issues / assumptions.
