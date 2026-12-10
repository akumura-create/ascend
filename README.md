# ASCEND

Reon's personal level-up training app: a home-screen web app for iPhone. Your data stays on your phone.

## Put it on your iPhone (one time)

1. On your PC, create a free account at github.com (if you don't have one).
2. Create a new **public** repository named `ascend` (leave it empty: no README).
3. Push this folder to it (Claude does this with you):
   ```
   git remote add origin https://github.com/<your-username>/ascend.git
   git push -u origin main
   ```
4. On GitHub: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)` → Save**. Wait about a minute.
5. On your iPhone, open **Safari** (it must be Safari) and go to `https://<your-username>.github.io/ascend/`.
6. Tap **Share** (the square with an arrow) → **Add to Home Screen** → **Add**.
7. Open **ASCEND** from your home screen and do the 5-field setup.

## What is inside

- **Dashboard**: level ring, what is on now, priorities, quests, habits, and the top of today's news.
- **Daily Brief**: important world news from Wikipedia's Current events. Needs internet; the last copy is kept.
- **Schedule**: your events plus a suggested day around them. Drag a block by its dots to change the time, or onto a day to move it. Drag tasks onto the day.
- **Quests**: your own quests with difficulty, XP, deadlines, recurrence, history and milestones.
- **Train**: week strip, muscle map, lift history, live workout screen, and a boxing timer with PUSH MODE.
- **Reading Room**: a library with covers, search, filters and sorting. Add paper books or import a PDF or EPUB, remove books, and jump to any page. The reader has contents, a page slider and paper, sepia or dark themes. Set pages per day or a finish-by date, and a session opens at today's pages. Imported files stay on the phone and are not in the backup file.
- **Coach and Cindy**: the Train tab has a coach (check in how you feel; it suggests a lighter session or a short finisher) and technique cues for every exercise. Cindy (5 pull-ups, 10 push-ups, 15 squats for 10, 15 or 20 minutes) is available on boxing days and under More.
- **Weather**: set your location once to see today's forecast and what to wear, on the dashboard and in the greeting.
- **Music**: a Spotify remote (see below).
- **Assistant** (tap your warrior): rename it in Settings. Without an API key it only runs commands and data reports. With your own Groq or Anthropic key it converses and can add tasks, notes, events, quests, goals and flashcards.
- **More**: Notes, Analytics, Daily Reflection, Focus, Goals & Skills, To-Do, Progress, Research, Settings.

## Spotify controls (optional, needs Premium)

1. Open **More → Music**. It shows the exact address to register.
2. On developer.spotify.com/dashboard, create an app, add that address under **Redirect URIs**, tick **Web API** and save.
3. Copy the **Client ID**, paste it into the app and tap **Connect Spotify**. No secret is needed.
4. If sign-in ends up in Safari, copy that page's address and paste it into the box on the Music screen.

It controls whatever is playing in the Spotify app, so start a song there first.

## Updating the app

After a change is pushed to GitHub, open the app on your phone. An **"Update ready"** banner appears: tap **Reload**. If it doesn't appear, close the app fully and open it again.

## Your data

- Everything is stored on the phone, in the app's own storage.
- On Sundays the report has a **Back up now** button. It saves a backup file to Files or iCloud Drive. You can also export or import in **More → Settings**.
- If you delete the home-screen app, your data goes with it, so keep a backup.

## Things a web app can't do on iPhone

- **Reminders only while open.** Event reminders and quest alerts fire while the app is open or recently in the background. For anything that must reach you, use iPhone alarms.
- **Steps are typed in.** Check the Health app in the evening and tap Steps.
- **Sound** needs the ringer switch on. The bag timer keeps the screen awake while it runs.

## For development

- `npm test` runs the logic tests (Node 20+).
- `node scripts/serve.mjs` serves the app at http://localhost:5173.
- Test URL options: `?today=YYYY-MM-DD` pretends it's another day, and `?fast=1` makes the bag timer 30× faster.
- `node scripts/make-icons.mjs` regenerates the icons.
- Bump `VERSION` in `sw.js` on every deploy so phones fetch the new files.
