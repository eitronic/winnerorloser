# winnerorloser

A daily checklist and public history at [eitronic.github.io/winnerorloser](https://eitronic.github.io/winnerorloser/).

## Using the checklist

Open the [owner checklist](https://eitronic.github.io/winnerorloser/#owner) and use the GitHub link to create a fine-grained personal access token. Select **Only select repositories**, choose **winnerorloser**, and confirm **Contents: Read and write**. Give the token an expiration. Enter it in Owner mode, tap the completed habits, then tap **✓** to save. Bookmark the owner link on your phone for quick access. The token is kept only in the open page's memory. Exit Owner mode when finished. GitHub also lets you revoke the token from its settings.

Each save commits directly to GitHub. The dashboard updates locally after a successful save, and the public version updates after GitHub Pages publishes. A win requires all five checks. Each saved result adds a box in date order. A complete day appears as a win immediately after saving. An incomplete saved day appears as a loss after midnight Eastern. Hover, focus, or tap a box to reveal its date. The public view omits unsaved and future dates, with days determined by America/New_York.

## Project layout

- `docs/index.html` and `docs/style.css` define the dashboard.
- `docs/app.js` renders the dashboard and handles GitHub-authenticated editing.
- `docs/scores.js` provides Eastern dates and filters saved history.
- `docs/scores.json` holds the tracking start date and daily bitmasks. Bits 0–4 represent move, read, write, floss, and schedule next day in that order.
- `docs/.nojekyll` enables direct static publishing.
- `AGENTS.md` records the maintenance instructions for Codex.

## Preview and deploy

Run `python3 -m http.server 8000 --bind 127.0.0.1 --directory docs` from the repository and visit `http://127.0.0.1:8000/`. Owner mode uses the live repository, including from a local preview. Use mocked requests for write tests.

GitHub Pages publishes the `/docs` folder of the `main` branch automatically on pushes. Before changing the site, pull the latest commits, including checklist saves. After pushing, check the [Pages build history](https://github.com/eitronic/winnerorloser/actions) and verify the public site. This project has no production package dependencies or build command.

## Rollback

Pull the latest `main` branch. Revert the faulty site commit with `git revert <commit>`, inspect the diff to confirm the latest `docs/scores.json` is preserved, and push the revert. If a mixed commit includes score changes, restore only the affected site files in a new commit. For an incorrect score, correct only the affected date in `docs/scores.json` and commit the fix. Verify the subsequent Pages build and public site.
