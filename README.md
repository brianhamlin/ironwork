# Ironwork

**Strength through consistency.** A local-only double progression tracker and guided 20-minute kettlebell and bodyweight EMOM. No build step or account.

## Use

- **Tracker:** Adjust each set independently. When all four sets reach the maximum, increase weight or enter a harder bodyweight variation and confirm the reset to your minimum. Editing targets alone leaves recorded reps intact. Each set contributes up to its own maximum to the progress bar.
- **Workout:** Start with five seconds of preparation, then do the prescribed reps at the beginning of each minute and rest for the remainder. Shoulder presses show both sides. Finishing never changes your tracker.
- **Settings:** Toggle sound, reorder exercises within each round, or switch to kettlebell-first blocks (12 minutes of swings, presses and squats; eight minutes of push-ups and chin-ups). Order and layout changes take effect on the next workout. Export a JSON backup or import one to replace tracker data and preferences after confirmation.

## Deploy to GitHub Pages

Push the files to a branch. In the repository’s **Settings → Pages**, select **Deploy from a branch**, then your branch and **/(root)**. Open the published HTTPS URL, normally `https://<owner>.github.io/<repository>/`. Keep the trailing slash for the repository entry URL. The manifest, icons, modules, and worker all resolve relative to that directory. For local use, serve the directory over `http://localhost` (for example, `python3 -m http.server 8000`); opening `index.html` as a local file is not supported.

## Install on iPhone

1. Open the deployed HTTPS URL in Safari.
2. Use **Share → Add to Home Screen**, leave **Open as Web App** enabled if offered, then tap **Add**.
3. Launch Ironwork from its icon while online once so the standalone app can cache its files. Subsequent launches can work offline. Back up from Safari and import into the installed app if your iOS version keeps their storage separate.

## Storage, timer, and updates

- Sets and preferences live in that browser’s local storage. Clearing site data, using a different origin or app context, or browser storage eviction can remove or separate them. Export a backup before moving devices or clearing data. An active workout is not saved across reloads or OS termination.
- Keep the app visible for cues. Safari and iOS may suspend JavaScript or audio when locked or backgrounded. On return, Ironwork uses elapsed wall-clock time to show the correct interval without replaying missed cues. If iOS interrupts audio, tap Pause and Resume to attempt to restore it. Screen Wake Lock is requested where supported but may be unavailable or revoked by the OS. Manual changes to the device clock can affect a running timer.
- For each app-shell release, increment `CACHE`’s version in `sw.js`. A new worker stages the full shell before activating and waits until all windows using the previous worker close, so updates don’t interrupt a workout. Close the old tabs or installed window and reopen to use the new version. The first online visit is needed to install the cache.
