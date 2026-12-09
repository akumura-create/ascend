# Level-Up App — Design

*Working name: **ASCEND** (rename any time). Date: 2026-12-08.*

## Intent

A personal iPhone app, for one user only, that turns getting fit and living healthier into a game with levels, quests and stats. It is shaped by the user's real routine: a 4-day Upper/Lower home-gym split with bag rounds, six daily habits, and a Mon–Fri 9-to-5 work-from-home job. Success means the user opens it every day, follows the plan, and sees their numbers go up.

## Goals
- Show **today's quests** the moment the app opens.
- Run the user's **workout plan** exactly as written, with set logging, last week's numbers as targets, and progression hints.
- A **timer** for rest between sets and for bag rounds.
- A **level-up system**: XP, levels, ranks, four stats, streaks, and Penalty Quests.
- A **To-Do page** for anything else in life.
- A **minimal, aesthetic, masculine look** (see *Look* below).

## Non-goals
- No App Store release and no other users, accounts, servers or sync.
- No Apple Health integration. A web app can't read it.
- No nutrition logging beyond a protein total.

## Anti-goals
- **It must not be a chore.** Logging a set takes at most two taps. If tracking feels like homework, the app has failed.
- **No copying other brands or characters.** Nothing from Solo Leveling, no Batman logo or bat symbols, and no Nothing logo or its proprietary font. Only the *mood* is borrowed.
- **No clutter.** Every screen has one clear job. No gradients-everywhere, no glow overload.
- **Never lose progress.** Data loss would kill motivation.

## Constraints
- **Platform:** a web app (PWA) added to the iPhone home screen through Safari. It's built on Windows and hosted on **GitHub Pages**.
- **Storage:** data is kept on the phone (`localStorage`/IndexedDB), with an **Export / Import backup** to a JSON file.
- **What iOS doesn't allow web apps to do:**
  - **No scheduled reminders.** Real push notifications would need a server. Reminders only show when the app is open.
  - **No vibration.** Timer cues use sound and visuals.
  - **Timers have to survive the screen locking.** They're stored as end timestamps, not countdowns, so they stay correct when the app is reopened. While the timer runs, the app uses the Wake Lock API to keep the screen on.
  - **Steps can't be read automatically.** They're entered by hand from the Health app.
- **Offline:** a service worker caches the app so it works at the gym with no signal.

## Approaches considered (hosting)
| Option | Trade-off |
|---|---|
| **GitHub Pages (chosen)** | Free and permanent; updates by `git push`. Needs a free GitHub account. |
| Netlify Drop | Fastest first link, but every update is a manual drag-and-drop. |
| Local PC server | Only works while the PC is on and the phone is on the same Wi-Fi; used only during development. |

The user chose GitHub Pages because tweaks after launch are expected.

## What the user decided

### Workout plan (from *Home Gym Routine.pdf*)
| Day | Session |
|---|---|
| Mon | Upper A: Strength |
| Tue | Lower A: Squat focus |
| Wed | Bag rounds |
| Thu | Upper B: Size |
| Fri | Lower B: Hinge focus |
| Sat | Bag rounds + walk |
| Sun | Rest / walk |

- **Upper A:** Bench 4×5 · Barbell row 4×6–8 · Standing OHP 3×6–8 · Pull-ups 3×6–10 (add weight at 10+) · Hammer curl 3×10–12 · Barbell shrug 3×10–12 · Plate lateral raise 3×12–15 · Rope triceps pushdown 3×10–12
- **Lower A:** Back squat 4×5 · RDL 3×8 · Split squat/reverse lunge 3×8–10/leg · Calf raise (bar on back) 4×12–15 · Hanging leg raise 3×10–15
- **Upper B:** Close-grip bench 3×8–10 · Chin-ups 3×8–12 · Lat pulldown 3×10–12 · Close-grip push-ups 2×failure · Plate lateral raise 3×12–15 · Rope curl 3×10–12 · Rope face pull 3×15
- **Lower B:** Deadlift 3×5 · Front/pause squat 3×6–8 · Barbell hip thrust 3×10–12 · Calf raise 4×12–15 · Plank 3×45–60 s
- **Bag rounds (Wed, Sat):** 6–8 × 3 min work / 1 min rest, with 20–30 s all-out bursts.
- **Cardio:** incline walk 3–4×/week, 30 min at 10–12% and 3–3.5 mph.

**Progression rules, which the app applies:**
- Sets of 5: suggest +5 lb (upper) or +5–10 lb (lower) once every rep is done.
- Rep ranges: when the top of the range is hit on every set, suggest adding weight and dropping to the bottom of the range.
- Rest timer defaults: 2–3 min for heavy sets (the 4×5 and 3×5 lifts), 60–90 s for accessories.
- Deload reminder every 6–8 weeks: half the sets, same weights.
- Motto shown on the workout screen: *"Beat last week by one rep or five pounds."*

### Daily quests (all six kept)
1. **Train**: today's session, or "Rest" on Sunday
2. **Steps**: 8,000+ (entered by hand)
3. **Water**: target set at setup (default 3 L)
4. **Protein**: target set from body weight
5. **Sleep**: in bed by a set time, aiming for 7–9 hours
6. **Work-hours movement**: short walk breaks during 9–5 on workdays

Finishing all six gives a **Daily Quest Complete** bonus.

### Missed days: the middle option
If a day's quests aren't finished, the next day starts with a **Penalty Quest**, such as an extra bag round or 2,000 extra steps. Finishing it keeps the streak. Skipping it resets the streak.

### Schedule
The user works from home Mon–Fri, 9 to 5. Training happens outside those hours.

### To-Do page
A separate page for anything outside the six daily quests.
- *Builder's call:* each to-do has a title and an optional due date. Overdue ones float to the top. Tap to complete, swipe to delete.
- *Builder's call:* finishing a to-do gives 5 XP toward Discipline, so it feeds the same level-up system.
- Unfinished to-dos never trigger Penalty Quests. Only the six daily quests do.

### Opening greeting
Every launch plays a ~5 s greeting (mockup: `mockups/greeting-v1.html`): the level ring draws itself, then a time-of-day greeting appears ("Good evening,"), the user's name **Reon** comes in letter by letter, a red line draws, the motto shows, and it fades into Today. Tap anywhere to skip.

### Warrior (Progress page)
The Progress page shows a **male warrior sprite that evolves with rank**. There are 6 AI-generated stages, E → S, each with heavier armour and a stronger build. They're made as pixel-art sprites on a black background, and stage E is used as the reference image for the others so it stays the same character. The sprites are generated once, saved into the app, and work offline. Charts and lift records sit below the warrior.

### Stoic quotes (user request)
A built-in set of about 60 short quotes from Marcus Aurelius, Seneca and Epictetus, using public-domain translations or plain-English renderings. Each quote is tagged by theme: *discipline, adversity, effort, death/time, self-control*.
- **Greeting:** the day's quote replaces the motto line. It's one quote per day, the same all day, chosen from the date.
- **Today screen:** a small quote card at the top. Tap it for another quote.
- **After a workout:** an *effort* quote on the summary screen.
- **Penalty Quest:** shows with an *adversity* quote, such as "The impediment to action advances action."
- **Favourites:** long-press a quote to save it. Saved quotes are listed on the Progress page.

### Builder's additions (proposed by Claude, approved as part of this design)
Each one is chosen to make the app better *without* making it a chore.
1. **Rank-up reveal.** On reaching a new rank, a full-screen moment plays: the screen goes black, the new warrior sprite fades up from darkness with a red glow, then "RANK C" and a stoic quote appear. This is the payoff for weeks of work.
2. **Sunday Report.** Every Sunday, Today opens with a one-card weekly summary: sessions done (x/6), quests completed (%), new personal records, best lift of the week, and the weight trend. It includes one line on what to beat next week.
3. **Plate calculator.** On any barbell set, tap the weight to see which plates go on each side (e.g. 230 lb → 45 + 25 + 15 per side with a 45 lb bar). Useful in a home gym.
4. **Warm-up sets.** For the heavy lifts (bench, squat, deadlift, OHP, row), the app suggests 2–3 warm-up sets ramping to the working weight. These are optional and earn no XP, so they don't add any burden.
5. **Fast quest logging.** Water uses +250 ml / +500 ml buttons, and protein uses +20 g / +40 g buttons. Each quest takes one tap, with no typing.
6. **Smoothed body weight.** Weigh-ins are optional and quick to log. The chart shows a 7-day average line so daily ups and downs don't discourage.
7. **Backup nudge.** Since data lives only on the phone, the Sunday Report includes a one-tap "Back up now" button that exports the backup file to Files or iCloud Drive.
8. **Automatic deload week.** Every 7th week (inside the plan's 6–8 week range), sessions automatically show half the sets at the same weights, labelled "Deload week". Quests still count, so the streak is safe.

### Anime layer (user request: "Naruto, Bleach, Black Clover vibes, make it super cool")
Shonen-anime *feel* using the genre's general devices: training arcs, awakenings, auras, rivals, impact frames and technique names. **Nothing is taken from those shows:** no characters, names, techniques, symbols, quotes or art. Every name and line is original. None of these features adds anything to log; they're all payoff.
1. **Training Arcs and Episodes.** The program is told as a series. Each 6-week block is an **Arc** with a title (Arc I: *Foundation of Iron*, Arc II: *The Wall*, Arc III: *Awakening*…). Each session is an **Episode**: tapping Start plays a 1.5 s title card in black with a red brush-stroke line, "EPISODE 23" and an episode title ("The Weight Beneath"), plus a small kanji subtitle, e.g. 鍛錬 (*tanren*, forging/training).
2. **Limit Break.** If a session beats last week on *every* main lift, the finish screen plays an anime impact frame: speed lines, a short screen shake, a red flash and **LIMIT BROKEN**, with bonus XP.
3. **The Shadow (rival).** Your rival is *you from 4 weeks ago*. The Progress page shows "You vs. Shadow" on each main lift, like 230 vs 205. Passing your Shadow on a lift triggers a short "Shadow defeated" moment.
4. **Aura.** A glow behind the warrior sprite reflects your streak: none, then faint embers at 3 days, a steady red aura at 7, and roaring flames at 30. Missing a day dims it; finishing the Penalty Quest restores it.
5. **Technique names.** Each main lift has an original "technique" name that unlocks as you get stronger, shown under the exercise name. Examples: Back Squat is *Earthbreaker*, Deadlift is *Mountain Pull*, Bench is *Iron Palm Thrust*, OHP is *Heaven Lift*, Row is *Undertow*. Hitting strength milestones upgrades them (*Earthbreaker → True Earthbreaker → Earthbreaker: Final Form*).
6. **Inner Voice.** Alongside the stoic quotes, a set of original shonen-style lines in the same rotation, e.g. "Your limit is only where you stopped last time." and "Nobody is coming. Get up anyway." These are written for this app.
7. **Anime styling touches:** a brush-stroke red underline for big moments, kanji watermarks very faint behind headers (力 strength, 忍 endurance, 気 vitality, 律 discipline for the four stats), and a punchy impact sound on records. The everyday screens stay Apple-clean; the anime energy comes out only at the big moments.

### Look
*Superseded by mockup v2 (`mockups/look-v2.html`): Apple-style iOS dark mode, using the system font, rounded cards, grouped lists, a frosted tab bar, and red as the only accent. The notes below about dot-matrix and Nothing OS no longer apply.*
The user asked for **minimal, aesthetic and masculine**, in the spirit of **Nothing OS** and **Batman**.
- **Nothing OS influence:** monochrome, lots of black space, a **dot-matrix display font** for big numbers and headings (an open-licence one such as *Doto*), a clean monospace or grotesk for body text, thin lines and dot grids, and a single red accent used sparingly.
- **Batman influence:** near-black and charcoal surfaces, hard edges, heavy and serious, nothing cute or colourful. Think armour and night, without any bat imagery.
- **Palette:** true black `#000`, charcoal panels, off-white text, grey secondary text, and one accent red for the active state, personal records and Penalty Quests.
- **Game elements stay but get quieter:** level-ups and quest completions are short dot-matrix flashes, not big glowing windows.

## Builder's calls (proposed; the user can change any of them)
- **XP:** 10 per quest, 5 per logged set, 50 per completed workout, 25 for beating last week on any lift (a "personal record"), and 50 for Daily Quest Complete. Levels follow a gently rising XP curve.
- **Ranks E → D → C → B → A → S** come from milestones, not XP. Examples: E→D = 2 full weeks of sessions done; higher ranks need longer streaks and strength gains (like +50 lb on squat). The exact table is settled while building.
- **Stats:**
  - Strength: lifting volume and personal records
  - Endurance: bag rounds, walks, steps
  - Vitality: sleep, water, protein
  - Discipline: streaks and Daily Quest Completes
- **Protein target:** 0.8 g per lb of body weight, editable.
- **First-run setup:** body weight, usual training time, bedtime, water target, and the program start date (which decides the week number and deload timing).
- **Screens:**
  - **Status:** level, rank, stats, streak
  - **Quests:** today's six
  - **Workout:** the session, set logging, timer
  - **To-Do:** personal task list
  - **Progress:** weight and lift charts, history
  - **Settings:** targets, backup
- **Tech:** plain HTML, CSS and JavaScript with no framework, in one small folder. That keeps it fast, works offline, and makes it easy to host and edit.
- **Sound:** a bell at each round start and end and a chime when a rest finishes. It starts after the user's first tap, which iOS requires.
- **Weight units:** lb.

## Left to the builder
The exact visual design within the *Look* section, the animations, the XP curve numbers, the full rank milestone table, and the wording of the pop-ups.
