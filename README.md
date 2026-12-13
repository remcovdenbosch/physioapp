# Physio

Private physiotherapy tracker that installs on an iPhone home screen. Plain HTML, CSS and JavaScript: no build step, no server, no tracking.

## Privacy
- All personal data (exercises, logs, pain scores, notes) is stored only on the device, in IndexedDB.
- Every record is encrypted with AES-256-GCM. The key comes from the PIN (PBKDF2-SHA256, 600,000 rounds) and is only kept in memory while the app is unlocked.
- These hosted files contain no personal data. Backups are files the user saves (encrypted with the PIN, or readable JSON).
- A forgotten PIN cannot be recovered: erase and restore a backup.

## Hosting on GitHub Pages
1. Put these files in the root of a GitHub repository.
2. Settings → Pages → Deploy from branch → `main`, folder `/ (root)`.
3. Open `https://<user>.github.io/<repo>/` in Safari on the iPhone, tap Share → Add to Home Screen.

## Updating
Change files, then bump `VERSION` in `sw.js` so phones fetch the new version (it applies on the next launch).

## Structure
- `js/store.js` encrypted storage and backups
- `js/app.js` screens and logic
- `js/figures.js` stick-figure SVG animations (add a new key to `ANIMATIONS`)
- `js/seed.js` starting lists, pain areas, example exercises
- `js/charts.js` small SVG charts

## Data model
- A **series** (list) is a group of exercises done in one go, as a **round**. Each series has a suggested schedule and number of rounds per day; any series can be started on any day, as often as wanted.
- A day holds its rounds (`sessions`), each with a log per exercise: done, sets (`{reps}` or `{secs}`, optional `kg`) and effort.
- This grows into a gym tracker as-is: series such as Push / Pull / Legs, with weight logged per set.
