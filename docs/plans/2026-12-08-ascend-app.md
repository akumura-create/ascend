# ASCEND Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A personal iPhone home-screen web app (PWA) that runs Reon's 4-day Upper/Lower plan and six daily quests as a level-up game, with a warrior that evolves by rank.

**Architecture:** Plain ES modules with no framework and no build step. Pure logic lives in `js/core/` and is unit-tested with Node's built-in test runner. Screens live in `js/ui/`, each exporting `render(root, ctx)`, and are verified in the browser. All state is one JSON object in `localStorage`. XP, level, stats and rank are always **derived** from the logs, never stored, so undoing a check can't double-count.

**Tech Stack:** HTML/CSS/JS (ES2022 modules), Node 26 `node --test`, a service worker for offline use, GitHub Pages hosting.

**Spec:** `docs/design.md` (with mockups `mockups/look-v2.html`, `mockups/greeting-v1.html`, `mockups/warrior-ranks.html`).

## Global Constraints
- Look = `mockups/look-v2.html`: true black `#000`, cards `#1c1c1e`/`#2c2c2e`, separators `#38383a`, dim text `#8e8e93`, single accent red `#ff453a`, system font stack `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Inter, sans-serif`, rounded cards (14–16 px radius), frosted tab bar with four tabs: Today · Train · To-Do · Progress.
- No content from Solo Leveling, Naruto, Bleach, Black Clover or Batman: no names, symbols, techniques or quotes. All anime names and Inner Voice lines are original.
- Units: lb. User name: **Reon**. Week starts Monday.
- Six daily quests: Train, Steps 8,000, Water (default 3 L), Protein (0.8 g × body-weight lb), Sleep (in bed by set time), Work-hours movement (Mon–Fri only).
- Missed day → Penalty Quest next day; finishing it keeps the streak, skipping it resets it to 0.
- XP: quest 10, set 5, workout 50, record 25, all-six bonus 50, to-do 5, penalty done 20, Limit Break 100.
- Data loss is the worst failure: every write goes through `save()`, and import never overwrites until the file is fully valid.
- Logging a set ≤ 2 taps; quests 1 tap (water +250/+500 ml, protein +20/+40 g).
- Works offline after first load; timers survive a screen lock (timestamps, not countdowns).

## Review Focus
1. **App not opened for several days** → the streak resets once, at most one Penalty Quest exists, and nothing crashes (test in Task 4).
2. **Midnight passes while the app is open, or it's resumed the next day** → it rolls over to the new day on `visibilitychange`/focus (test in Task 4 via `rollover` being idempotent; wiring in Task 7).
3. **Screen locks mid-timer** → on return the timer shows the correct remaining time or the correct later round (tests in Task 6).
4. **Corrupt or foreign backup file imported** → it's rejected with a message and current data is untouched (test in Task 5).
5. **First-ever session / bodyweight / timed exercises** (no history, pull-ups, push-ups to failure, plank seconds) → no `NaN`, sensible targets (tests in Task 2).

---

## File Structure
```
level-up-app/
  index.html  manifest.webmanifest  sw.js  package.json  .gitignore
  css/app.css
  assets/warrior/rank-{e,d,c,b,a,s}.jpg   (exists)   assets/icons/icon-{180,192,512}.png
  js/main.js                 app shell: state, router, tab bar, rollover wiring
  js/core/dates.js           day keys, weekdays, program week, arcs, deload
  js/core/program.js         the workout plan as data + technique names
  js/core/progression.js     next-target suggestions, records, warm-ups, plates
  js/core/xp.js              XP total, level curve, stats, ranks
  js/core/quests.js          daily quests, completion, streak, penalty rollover
  js/core/store.js           default state, load/save, export/import backup
  js/core/timer.js           timestamp timers, bag-round phase plan
  js/core/quotes.js          stoic + Inner Voice quotes, daily pick
  js/ui/{greeting,setup,today,train,bag,todo,progress,settings,moments,sound}.js
  tests/*.test.mjs
```

---

### Task 1: Project scaffold + dates

**Files:** Create `package.json`, `.gitignore`, `js/core/dates.js`, `tests/dates.test.mjs`

**Interfaces — Produces:**
- `dayKey(date: Date): string` gives a local `"YYYY-MM-DD"`
- `addDays(key: string, n: number): string`
- `daysBetween(a: string, b: string): number`, which is b − a in whole days
- `weekdayIndex(key): number`, where 0 = Mon … 6 = Sun
- `programWeek(startKey, key): number`, 1-based; the week containing startKey is week 1, counted from Mondays
- `isDeloadWeek(week): boolean`, true when `week % 7 === 0`
- `arcFor(week): {n: number, title: string}` with 6-week arcs, titles `["Foundation of Iron","The Wall","Awakening","Forged in Silence","The Long Night","Ascension"]` (cycling with `n` growing)
- `episodeNumber(sessionsDoneBefore: number): number`, which is +1

- [ ] **Step 1:** `git init`. Add `package.json` with `{"name":"ascend","private":true,"type":"module","scripts":{"test":"node --test tests/"}}` and `.gitignore` with `node_modules/`, `.superpowers/`.
- [ ] **Step 2: Write failing tests** in `tests/dates.test.mjs`:
  - `dayKey(new Date(2026,11,8,23,59))` gives `"2026-12-08"`
  - `addDays("2026-12-31",1)` gives `"2027-01-01"`
  - `daysBetween("2026-12-08","2026-12-11")` gives `3`
  - `weekdayIndex("2026-12-07")` gives `0` and `weekdayIndex("2026-12-13")` gives `6`
  - `programWeek("2026-12-09","2026-12-13")` gives `1` and `programWeek("2026-12-09","2026-12-14")` gives `2`
  - `isDeloadWeek(7)` is true and `isDeloadWeek(6)` is false
  - `arcFor(1).title` gives `"Foundation of Iron"`, `arcFor(7).n` gives `2`, and `arcFor(37).title` gives `"Foundation of Iron"`
- [ ] **Step 3:** Run `npm test`. Expected: FAIL (module not found).
- [ ] **Step 4:** Implement `js/core/dates.js`. Parse keys as local dates (`new Date(y, m-1, d)`) and compute day differences with `Math.round` over ms/86400000 to survive DST.
- [ ] **Step 5:** Run `npm test`. Expected: all pass.
- [ ] **Step 6:** Commit `feat: scaffold and date helpers`.

### Task 2: Program data + progression

**Files:** Create `js/core/program.js`, `js/core/progression.js`, `tests/progression.test.mjs`

**Interfaces — Produces:**
- `SCHEDULE: string[7]` = `["upperA","lowerA","bag","upperB","lowerB","bagWalk","rest"]`, indexed by `weekdayIndex`
- `SESSIONS: Record<id,{name, focus, exercises: Exercise[]}>`, where `Exercise = {id, name, sets, repMin, repMax, kind:"barbell"|"bodyweight"|"cable"|"timed"|"failure", upper:boolean, heavy:boolean, mainLift:boolean}`. Every exercise and set×rep range comes **verbatim** from design.md → *Workout plan*. Use `repMin=repMax=5` for the 4×5/3×5 lifts. Plank is `kind:"timed"`, repMin 45, repMax 60 (seconds). Close-grip push-ups are `kind:"failure"`. Pull-ups and chin-ups are `kind:"bodyweight"`. `heavy:true` marks bench, squat, deadlift, OHP, row and close-grip bench. `mainLift:true` marks bench, squat, deadlift, OHP and row.
- `BAG = {rounds:8, minRounds:6, workSec:180, restSec:60, burstSec:25}`
- `TECHNIQUES: Record<mainLiftId,{names:[string,string,string], gains:[0,50,100]}>` (lb gained over the first logged top weight):
  - squat: Earthbreaker
  - deadlift: Mountain Pull
  - bench: Iron Palm Thrust
  - ohp: Heaven Lift
  - row: Undertow
  
  The tiers are `X`, `True X`, `X: Final Form`.
- `suggestNext(ex: Exercise, lastSets: {weight:number, reps:number}[] | null): {weight:number|null, reps:number, note:string}`
- `isRecord(current: Set[], last: Set[]|null): boolean`
- `warmups(workWeight:number, bar=45): {weight, reps}[]`
- `platesPerSide(total:number, bar=45, plates=[45,35,25,10,5,2.5]): number[] | null`
- `deloadSets(sets:number): number`, which is `Math.ceil(sets/2)`
- `techniqueName(liftId, gainLb): string`

- [ ] **Step 1: Write failing tests:**
  - With fixed 5s, all sets hit 5:
    - `suggestNext(bench,[{225,5}×4])` gives `{weight:230, reps:5}`
    - `suggestNext(squat,[{225,5}×4])` gives `{weight:235, reps:5}` (lower +10)
    - one set at 4 reps gives the same weight
  - Rep range:
    - `suggestNext(row 6–8,[{135,8}×4])` gives `{weight:140, reps:6}`
    - with `[{135,8},{135,7},{135,6},{135,6}]` it gives `{weight:135, reps:7}` (lowest set +1, capped at repMax)
  - No history: `suggestNext(bench,null)` gives `{weight:null, reps:5}` with a note containing `"first"`. `suggestNext(pullups,[{0,10}×3])` gives `{weight:0, reps:10}` and its note mentions adding weight. `suggestNext(plank,null).reps` gives `45`.
  - `isRecord`:
    - `isRecord([{230,5}],[{225,5}])` is true
    - `isRecord([{225,6}],[{225,5}])` is true
    - `isRecord([{225,5}],[{225,5}])` is false
    - `isRecord([{225,5}],null)` is false
  - `warmups(225)` gives `[{90,5},{135,3},{180,2}]`, each rounded to the nearest 5. `warmups(60)` gives `[]`.
  - `platesPerSide(230)` gives `[45,35,10,2.5]` (greedy largest-first, 92.5 per side). `platesPerSide(47)` gives `null`. `platesPerSide(45)` gives `[]`.
  - `techniqueName("squat",0)` gives `"Earthbreaker"`, and `techniqueName("squat",120)` gives `"Earthbreaker: Final Form"`.
  - Every exercise in `SESSIONS` has `sets>0` and `repMin<=repMax`.
- [ ] **Step 2:** `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement both files. `suggestNext` rules:
  - If `repMin===repMax` and every set ≥ repMax, add 5 (upper) or 10 (lower).
  - Rep range with every set ≥ repMax: add 5 and drop to repMin.
  - Otherwise keep the weight and use `min(repMax, min(reps)+1)`.
  - Bodyweight at the top of the range gives a note to add 5 lb.
  - Timed works the same as a rep range, but in seconds.
  - Failure gives `{weight:0, reps: last best}`.
  
  `isRecord` compares the heaviest weight, then the total reps at that weight.
- [ ] **Step 4:** `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: workout program and progression rules`.

### Task 3: XP, level, stats, rank

**Files:** Create `js/core/xp.js`, `tests/xp.test.mjs`

**Interfaces:**
- **Consumes:** state shape from Task 5 (`days`, `workouts`, `todos`, `penaltyLog`) and `isRecord` from Task 2.
- **Produces:**
  - `XP` constants (Global Constraints)
  - `xpToNext(level): number` = `100 + 50*(level-1)`
  - `levelFromXp(total): {level, into, needed}`
  - `totalXp(state): number`
  - `stats(state): {str, end, vit, dis}`
  - `RANKS = ["E","D","C","B","A","S"]`
  - `rankFromProgress(p:{sessions, bestStreak, squatGain, deadliftGain, benchGain}): string`
  - `progressFacts(state)`, which produces that `p`

Rank table (all conditions are required):

| Rank | Requirements |
|---|---|
| D | sessions ≥ 12 |
| C | sessions ≥ 36 and bestStreak ≥ 14 |
| B | sessions ≥ 72, bestStreak ≥ 30, squatGain ≥ 50 |
| A | sessions ≥ 144, bestStreak ≥ 60, squatGain ≥ 100, deadliftGain ≥ 100 |
| S | sessions ≥ 288, bestStreak ≥ 100, squat and deadlift gains ≥ 150, benchGain ≥ 75 |

A session is a finished workout, including bag days.

Stats (each starts at 1):
- `str` = 1 + ⌊lift sets / 20⌋ + records
- `end` = 1 + ⌊bag rounds / 8⌋ + ⌊days with steps ≥ 8000 / 7⌋
- `vit` = 1 + ⌊days with water, protein and sleep all done / 3⌋
- `dis` = 1 + ⌊all-six days / 2⌋ + ⌊todos done / 10⌋ + penalties done

- [ ] **Step 1: Write failing tests:**
  - `levelFromXp(0)` gives `{level:1, into:0, needed:100}`, `levelFromXp(100).level` gives `2`, and `levelFromXp(249)` gives `{level:2, into:149, needed:150}`.
  - `rankFromProgress({sessions:11,…0})` gives `"E"`. `{sessions:40,bestStreak:13}` gives `"D"` (missing streak). `{sessions:72,bestStreak:30,squatGain:50}` gives `"B"`.
  - `totalXp(defaultState())` gives `0`.
  - A state with one finished workout of 3 sets, one record, and a day with all six quests gives `50+15+25+60+50 = 200`.
  - Un-checking a quest (removing it from the day log) lowers `totalXp` by 10.
- [ ] **Step 2:** `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement as pure functions over the state. Never mutate.
- [ ] **Step 4:** `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: xp, levels, stats and ranks`.

### Task 4: Quests, streak, penalty rollover

**Files:** Create `js/core/quests.js`, `tests/quests.test.mjs`

**Interfaces — Produces:**
- `QUEST_IDS = ["train","steps","water","protein","sleep","breaks"]`
- `questsFor(key, state): {id, label, target, unit, value, done, auto:boolean}[]`
  - train: on Sunday it's auto-done as "Rest". Otherwise it's done when a workout for `key` is finished.
  - steps: done when ≥ 8000.
  - water: done when ≥ `profile.waterMl`.
  - protein: done when ≥ `round(0.8*profile.weightLb)`.
  - sleep: a manual check, labelled "In bed by {profile.bedtime}".
  - breaks: target 4, Mon–Fri only; on Sat/Sun it's `auto` and done.
- `dayComplete(key, state): boolean`
- `PENALTIES = ["+2,000 steps","1 extra bag round (3 min)","50 push-ups"]`, picked by `daysBetween("2026-01-01", key) % 3`
- `rollover(state, todayKey): state`, which returns a new state. Idempotent, and processes every day `d` with `lastRollover < d < todayKey` in order:
  1. If `penalty?.day === d` and `!penalty.done`, set `streak = 0` and `penalty = null`.
  2. If `penalty?.day === d` and `penalty.done`, move it to `penaltyLog` and set `penalty = null` (the streak is kept).
  3. If `dayComplete(d)`, then `streak += 1` and `bestStreak = max`.
  4. Otherwise, if `d` itself was a penalty day that was just reset, do nothing. Else set `penalty = {day: addDays(d,1), text, done:false}`, unless `addDays(d,1) < todayKey`: then there's a gap, so set `streak = 0` and don't create a penalty.
  
  Finally set `lastRollover = addDays(todayKey,-1)`. For a first run (`lastRollover null`), set it to yesterday and change nothing else.
- `displayStreak(state, todayKey)` = `streak + (dayComplete(todayKey) ? 1 : 0)`

- [ ] **Step 1: Write failing tests:**
  - A complete Mon followed by rollover to Tue gives streak 1 and no penalty.
  - A missed Mon gives a Tue penalty with streak unchanged. With the penalty marked done, rollover to Wed keeps the streak and logs the penalty. With it not done, rollover to Wed sets streak 0.
  - **Gap (Review Focus 1):** with lastRollover Mon, missed Tue–Thu, and rollover to Fri, you get streak 0 and `penalty === null` (or a single penalty dated Fri, but never more than one). Assert that `penalty` is null or has `day==="Fri key"`.
  - **Idempotent (Review Focus 2):** `rollover(rollover(s,T),T)` deep-equals `rollover(s,T)`.
  - Sunday `train` is auto-done, and Saturday `breaks` is auto-done.
  - With protein for a 220 lb profile, the target is 176.
- [ ] **Step 2:** `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: daily quests, streaks and penalty quests`.

### Task 5: Store + backup

**Files:** Create `js/core/store.js`, `tests/store.test.mjs`

**Interfaces — Produces:**
- `STORAGE_KEY = "ascend.v1"`
- `defaultState(): State` with these fields:
  ```
  {version:1, profile:null, days:{}, workouts:[], todos:[], weights:[],
   favorites:[], penalty:null, penaltyLog:[], streak:0, bestStreak:0,
   lastRollover:null, rankSeen:"E", shadowsDefeated:[], lastBackup:null}
  ```
  - `profile = {name:"Reon", weightLb, trainTime, bedtime, waterMl, startKey}`
  - `days[key] = {steps, waterMl, proteinG, sleep:boolean, breaks}`
  - `Workout = {id, key, sessionId, episode, deload:boolean, finished:boolean, sets:{exId, weight, reps}[], bagRounds?:number}`
  - `Todo = {id, title, due:string|null, done:boolean, doneKey:string|null}`
  - `weights = {key, lb}[]`
- `load(storage = globalThis.localStorage): State`, which merges onto `defaultState()`
- `save(state, storage)`
- `exportBackup(state): string`, which is pretty JSON with `{app:"ascend", exportedAt, state}`
- `importBackup(text): State`, which **throws** an `Error` with a readable message unless `app==="ascend"`, `state.version===1`, and `days`, `workouts` and `todos` have the right types

- [ ] **Step 1: Write failing tests** using an in-memory `storage` stub (`getItem`/`setItem`):
  - Round-trip save then load.
  - `load` on empty storage gives `defaultState()`.
  - `load` on corrupt JSON in storage gives `defaultState()` and also keeps the corrupt text under `"ascend.v1.corrupt"` (no silent loss).
  - `importBackup(exportBackup(s))` deep-equals `s`.
  - **Review Focus 4:** `importBackup("{}")`, `importBackup("not json")` and `importBackup('{"app":"other"}')` each throw.
- [ ] **Step 2:** `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: storage and backup`.

### Task 6: Timers + quotes

**Files:** Create `js/core/timer.js`, `js/core/quotes.js`, `tests/timer.test.mjs`, `tests/quotes.test.mjs`

**Interfaces — Produces:**
- `restTimer(seconds, now): {endsAt}`, `remainingMs(t, now)` (never below 0), and `restSecondsFor(ex)` (150 if `ex.heavy`, else 75)
- `bagPlan({rounds, workSec, restSec, burstSec})`, which gives phases `[{kind:"work"|"rest", round, startMs, endMs}]`. There's no rest after the last round.
- `phaseAt(plan, elapsedMs)` gives `{done:boolean, index, kind, round, remainingMs, burstInMs:number|null}`. The burst is in the final `burstSec` of each work phase. `burstInMs` is the time until it starts, 0 while inside it, and null on rest.
- `Session = {startedAt, pausedAt:null|number, pausedTotal:number}` and `elapsed(session, now)`
- `QUOTES: {text, by, tags:string[]}[]`: at least 45 stoic quotes (Marcus Aurelius, Seneca, Epictetus) in public-domain or plain-English wording, at most 25 words each, plus at least 15 `by:"Inner Voice"` original lines. Tags come from `discipline, adversity, effort, time, self-control`.
- `quoteOfDay(key)`, which is deterministic (string hash of key mod length)
- `quoteByTag(tag, seed)`

- [ ] **Step 1: Write failing tests:**
  - `remainingMs(restTimer(90,0),30_000)` gives `60_000`, and at `200_000` gives `0`.
  - With an 8-round plan, `phaseAt(plan,0)` gives `{kind:"work",round:1,remainingMs:180000}`.
  - `phaseAt(plan,185_000)` gives `{kind:"rest",round:1}`.
  - `phaseAt(plan,160_000).burstInMs` gives `0` and `phaseAt(plan,100_000).burstInMs` gives `55_000`.
  - **Review Focus 3** (locked screen): `phaseAt(plan, 9*60_000)` gives round 3 work with the correct remaining time. Total length = 8×180 + 7×60 s, and after that `done:true`.
  - `elapsed` with a 10 s pause subtracts it.
  - `QUOTES.length >= 60`, every quote has text ≤ 25 words, and `quoteOfDay("2026-12-08") === quoteOfDay("2026-12-08")`.
  - `quoteByTag("adversity",1).tags` includes `"adversity"`.
  - No quote's `by` is anything other than Marcus Aurelius, Seneca, Epictetus or Inner Voice.
- [ ] **Step 2:** `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. Write the quotes yourself in plain English. Don't copy a modern translation verbatim.
- [ ] **Step 4:** `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: timers and quotes`.

### Task 7: App shell, setup, greeting

**Files:** Create `index.html`, `css/app.css`, `js/main.js`, `js/ui/setup.js`, `js/ui/greeting.js`, `js/ui/sound.js`, `.claude/launch.json` (a static server for preview: `npx -y http-server -p 5173 -c-1`)

**Interfaces:**
- **Produces:**
  - Every screen module exports `render(root: HTMLElement, ctx: Ctx)`, where `Ctx = {state, today:string, update(fn: (s)=>s): void, go(tab: "today"|"train"|"todo"|"progress"|"settings", params?): void, moment(name, data): Promise<void>}`
  - `update` applies `fn`, saves, and re-renders the current tab. It also compares `levelFromXp(totalXp)` before and after, and plays `moment("levelUp", level)` when the level rises (so to-dos and quests can level you up too)
  - `sound.js` exports `unlock()`, `bell()`, `chime()` and `impact()`, synthesised with the WebAudio API (no files)
- **Consumes:** store (T5), quests `rollover` (T4), dates (T1), quotes (T6).

- [ ] **Step 1:** Build `index.html`:
  - iOS meta tags: `apple-mobile-web-app-capable`, `black-translucent` status bar, `viewport-fit=cover`, theme-color `#000`
  - a link to the manifest
  - `<div id="app">` and `<nav id="tabs">`
  - load `js/main.js` as a module
  
  Build `css/app.css` from `look-v2.html`'s tokens and components (card, group, item, chk, pill, tabs, title) with `env(safe-area-inset-*)` padding.
- [ ] **Step 2:** In `main.js`:
  - load the state
  - if `!profile`, render setup
  - otherwise play the greeting (skip if the greeting already played within the last 10 minutes; store the time in `sessionStorage`), then go to Today
  - run `rollover` on load and on `visibilitychange` to visible (Review Focus 2)
  - add a hash router (`#today` etc.) and the tab bar from `look-v2`
- [ ] **Step 3:** `setup.js`: a single form with body weight (lb), usual training time, bedtime, water target (default 3000 ml) and program start date (default today). On submit, write `profile` with name `"Reon"`.
- [ ] **Step 4:** `greeting.js`: port `mockups/greeting-v1.html`. It shows the level from `levelFromXp(totalXp)`, the time-of-day greeting, "Reon" letter by letter, a red line, and `quoteOfDay(today)` in place of the motto. Tapping skips it, and it resolves when done. Call `sound.unlock()` on the first tap.
- [ ] **Step 5: Verify:** `preview_start` the server, clear localStorage, load it, complete setup, and see the greeting then an empty Today. Reload and the greeting replays. In the console, `localStorage["ascend.v1"]` has the profile.
- [ ] **Step 6:** Commit `feat: app shell, setup and greeting`.

### Task 8: Today screen

**Files:** Create `js/ui/today.js`

**Interfaces — Consumes:** `questsFor`, `displayStreak`, `levelFromXp`, `totalXp`, `stats`, `quoteOfDay`/`quoteByTag`, and `ctx.update`.

- [ ] **Step 1:** Build the layout per `look-v2` "Today":
  - the date and "Today" title
  - a quote card: the daily quote, tap for `quoteByTag(random)`, long-press toggles `favorites`
  - the hero card: level ring, rank pill, XP x/y, streak pill
  - four stat tiles with faint kanji watermarks: 力 STR, 忍 END, 気 VIT, 律 DIS
  - the quests group
- [ ] **Step 2:** Quest controls:
  - Steps: tap to open a numeric prompt.
  - Water: inline +250 and +500 buttons.
  - Protein: +20 and +40 buttons.
  - Sleep: a check.
  - Breaks: tap adds 1 (shows 0/4).
  - Train: tap goes to `#train`.
  - Long-press on water or protein undoes the last add.
- [ ] **Step 3:** Penalty: if `state.penalty?.day===today`, put a red-ringed row first with text from `PENALTIES` and a small `quoteByTag("adversity")` line below. Tapping marks it done.
- [ ] **Step 4:** All-six bonus: when the last quest completes, call `ctx.moment("questsComplete")`, a banner-style drop-down "Daily quests complete · +50 XP".
- [ ] **Step 5: Sunday Report** (when `weekdayIndex(today)===6`): a card at the top showing the past Mon–Sat:
  - sessions x/6
  - quest completion %
  - records this week
  - the best lift (largest top-set weight)
  - the weight 7-day-average change
  - "Beat next week: {lift} {weight+5} lb"
  - a **Back up now** button, which shares/downloads `exportBackup` via `navigator.share({files})` with a download-link fallback and sets `lastBackup`
- [ ] **Step 6: Verify** in the browser pane:
  - tap water +500 six times → Water is checked and XP goes up by 10
  - undo → XP goes back down
  - set the clock forward via the devtools console (override `ctx.today` with a `?today=YYYY-MM-DD` query param that main.js honours **only** when present) to check the penalty row and Sunday Report
- [ ] **Step 7:** Commit `feat: today screen`.

### Task 9: Train screen

**Files:** Create `js/ui/train.js`, `js/ui/moments.js`

**Interfaces:**
- **Consumes:** `SCHEDULE`, `SESSIONS`, `suggestNext`, `isRecord`, `warmups`, `platesPerSide`, `deloadSets`, `techniqueName`, `programWeek`, `isDeloadWeek`, `arcFor`, `restTimer`, `restSecondsFor`, `sound`.
- **Produces:** `moments.js` exports:
  - `episodeCard({episode, title, arc})` (1.5 s)
  - `limitBreak()`
  - `levelUp(level)`
  - `rankUp(rank, imgSrc, quote)`
  - `shadowDefeated(lift)`
  - `banner(text)`
  
  Each returns a Promise resolved when it's dismissed or finished, and all are wired into `ctx.moment`.

- [ ] **Step 1:** Session overview: today's session from `SCHEDULE[weekdayIndex(today)]`, with a picker to train a different session.
  - `bag`/`bagWalk` hand off to the bag screen (Task 10).
  - `rest` shows "Rest day" plus an optional walk.
  - The header shows "Week N · Arc {n}: {title}", plus a **Deload week** pill when `isDeloadWeek`.
  - **Start** creates a Workout and plays `episodeCard`. The episode title comes from a list of 30 original titles (e.g. "The Weight Beneath", "Iron Does Not Lie") cycled by episode, with the kanji 鍛錬.
- [ ] **Step 2:** Exercise view per `look-v2` "Train":
  - title, plus `techniqueName` under main lifts
  - the "sets × reps · Last week W × R" line from the last finished workout with the same `exId`
  - set rows pre-filled from `suggestNext`
  - logging a set takes 1 tap on the check (2 if the weight or reps are edited)
  - in a deload week, the row count is `deloadSets(sets)`
  - checking a set starts the floating rest bar (`restSecondsFor`), and `chime()` plays at 0
- [ ] **Step 3:** Extras:
  - Heavy lifts show a collapsible "Warm-up" row from `warmups()`.
  - Tapping any barbell weight shows a sheet with `platesPerSide` ("45 · 35 · 10 · 2.5 per side", or "Can't make this weight").
  - A red record badge appears when `isRecord` against last week ("New record · +25 XP" plus `impact()`).
- [ ] **Step 4:** Finish workout:
  - Mark it finished.
  - If every main lift in the session is a record, play `limitBreak()`.
  - Show a summary: sets, records, and an XP gain from the before/after `totalXp`, plus `quoteByTag("effort")`.
  - Check for a level-up, and a rank change (`rankFromProgress` vs `rankSeen` → `rankUp`, then set `rankSeen`).
  - Check the Shadow: for each main lift, if today's top weight > the top weight 28+ days ago and the lift isn't already in `shadowsDefeated` for this 4-week window, play `shadowDefeated`.
- [ ] **Step 5: Verify** in the browser pane: run Upper A end to end and log all sets. On the second run with the `?today` override a week later, see suggestions +5, the record badge, and Limit Break when all main lifts beat last week. Confirm the rest bar survives reloading the page mid-rest (rebuilt from `endsAt` saved on the workout).
- [ ] **Step 6:** Commit `feat: train screen and big moments`.

### Task 10: Bag-round timer

**Files:** Create `js/ui/bag.js`

**Interfaces — Consumes:** `bagPlan`, `phaseAt`, `elapsed`, `BAG`, `sound`, and `moments.banner`.

- [ ] **Step 1:** Setup row: rounds 6/7/8 (default 8), then Start. The UI per `look-v2` "Round timer":
  - a red ring showing the progress of the current phase
  - big tabular time, WORK/REST label, "Round n of N"
  - round segments
  - "All-out burst in 0:12", which flashes red and plays `bell()` while in a burst
  - large Skip and Pause buttons
- [ ] **Step 2:** Timing:
  - Save `Session` timestamps on the workout (so a reload or lock resumes correctly — Review Focus 3).
  - Tick with `requestAnimationFrame` and only re-render on second change.
  - Play `bell()` at each phase change.
  - Request `navigator.wakeLock` while running and re-request it on `visibilitychange`.
  - Skip jumps to the next phase by adding to the elapsed offset.
- [ ] **Step 3:** On done, save `bagRounds` and finish the workout. The Saturday `bagWalk` adds a "30 min incline walk" check. Run the same finish flow as Task 9 Step 4 (shared function `finishWorkout(ctx, workout)` exported from `train.js`).
- [ ] **Step 4: Verify:** run 6 rounds with a `?fast=1` param that divides all durations by 30. Check the phases, burst flash, Pause and Skip, and that a reload mid-round resumes at the right phase.
- [ ] **Step 5:** Commit `feat: bag round timer`.

### Task 11: To-Do

**Files:** Create `js/ui/todo.js`

- [ ] **Step 1:** Layout per `look-v2` "To-Do":
  - an open count
  - open tasks sorted overdue first, then by due date, then those with no date; overdue shows "Overdue" in red; due labels read Today/Tomorrow/weekday within 6 days/"15 Dec"
  - a Completed group with the last 10
  - a "+ New Task" row opening an inline input plus an optional date input
- [ ] **Step 2:** Tap the circle to toggle done (set `doneKey` = today), swipe left or long-press to delete, with an "Undo" banner for 4 s.
- [ ] **Step 3: Verify:** add 3 todos with past, future and no dates and check the order. Complete one and XP goes up by 5. Delete and undo.
- [ ] **Step 4:** Commit `feat: to-do page`.

### Task 12: Progress + Settings

**Files:** Create `js/ui/progress.js`, `js/ui/settings.js`

- [ ] **Step 1:** Warrior hero: `assets/warrior/rank-{rank}.jpg` on black, with the rank letter and "Next rank" checklist (the unmet conditions from the rank table, with current values).
  - Aura: a CSS radial glow behind the sprite. None under 3 days, embers at 3+, a red aura at 7+, flames at 30+ (an animated flicker using `@keyframes`, disabled under `prefers-reduced-motion`). The level comes from `displayStreak`.
  - While a penalty is pending, the aura dims to the tier below.
- [ ] **Step 2:** "You vs. Shadow" list for the 5 main lifts: today's best top weight vs the best top weight from 28+ days ago, plus `techniqueName`.
- [ ] **Step 3:** Charts as inline SVG, no library:
  - Body weight: dots plus a 7-day average line, with a "+ Weigh in" button.
  - Per main lift: the top weight per week.
  - Then the "Saved quotes" list.
- [ ] **Step 4:** Settings (gear icon top-right on Progress):
  - edit the profile fields
  - Export backup and Import backup (file input → `importBackup` → confirm → replace; on error, show the message and change nothing)
  - "Replay greeting"
  - a dev-only "Preview rank-up" that plays `rankUp` for any rank, for checking art
- [ ] **Step 5: Verify:** set the profile start to 8 weeks ago and seed workouts via the console. Check the aura tiers, Shadow, charts, and the rank-up reveal for each of the six images. Importing a bad file leaves the data unchanged.
- [ ] **Step 6:** Commit `feat: progress page with evolving warrior, settings and backup`.

### Task 13: PWA + offline

**Files:** Create `manifest.webmanifest`, `sw.js`, `assets/icons/icon-{180,192,512}.png`

- [ ] **Step 1:** Manifest: `name:"ASCEND"`, `display:"standalone"`, `background_color` and `theme_color` `#000`, `start_url:"./"`, icons. Generate the icons with a Node script (`scripts/make-icons.mjs`, no dependencies; PNG encoding uses the built-in `zlib`): a black square with a white "A" drawn from a 16×16 bitmap scaled up, and a red underline.
- [ ] **Step 2:** `sw.js`:
  - pre-cache every app file plus the 6 warrior images under cache `ascend-v{N}`
  - cache-first for same-origin GET
  - on `activate`, delete old caches
  
  Register it in `main.js`. Bump `N` on every deploy. A visible "Update available — tap to reload" banner appears when a new SW is waiting.
- [ ] **Step 3: Verify:** in the browser pane, load, then check the network offline. Reload and the app still works. Application → Manifest shows no errors.
- [ ] **Step 4:** Run `npm test` (all pass). Commit `feat: installable offline PWA`.

### Task 14: Deploy to GitHub Pages + iPhone install

- [ ] **Step 1:** Final browser pass at iPhone size (`resize_window` mobile) over all four tabs and the moments. Fix any layout overflow at 375 px wide.
- [ ] **Step 2:** The user creates a free GitHub account and an empty **public** repo named `ascend` (Pages on the free plan needs a public repo; the app contains no personal data, since data stays on the phone). This is the user's step; Claude gives exact clicks.
- [ ] **Step 3:** `git remote add origin https://github.com/<user>/ascend.git` and `git push -u origin main`. Git Credential Manager opens a browser sign-in for the user.
- [ ] **Step 4:** The user enables Settings → Pages → Deploy from branch `main` / root. Wait about 1 min, then open `https://<user>.github.io/ascend/` in the browser pane and confirm it loads.
- [ ] **Step 5:** iPhone: open the URL in **Safari** → Share → **Add to Home Screen**, then open it from the icon and complete setup. Write these steps into `README.md` along with "how to update" (`git push`, then reopen the app twice for the new version).
- [ ] **Step 6:** Commit `docs: readme and install guide` and push.
