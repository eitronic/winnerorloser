# Maintaining winnerorloser

- This repository holds a public, read-only habit dashboard for visitors. Only the owner may write scores through GitHub-authorized repository access.
- Keep the site in `docs/` and use relative asset paths so it works under `/winnerorloser/`. Keep the vanilla HTML, CSS, and JavaScript setup unless a requested feature requires a build step.
- Preserve the five habits and their stored bit order. A complete day is a win. An incomplete saved past day is a loss. Display past days only when saved and omit future dates. Keep the public screen limited to the checklist and result boxes. Reveal dates on hover, keyboard focus, or tap. Append saved results in date order and show an immediate win only after a complete day is saved. The owner editor lives at the #owner fragment. Dates use America/New_York. Preserve historical scores when changing the dashboard or deploying a rollback.
- Never commit GitHub credentials or store the browser token in persistent web storage. Keep GitHub write requests authenticated, pinned to the score file, and guarded by its latest file SHA.
- Before pushing, check the diff, preview the site on a narrow and a wide screen, and exercise the saved history and checklist interactions when affected. Use synthetic scores in temporary test data only.
- Push tested updates to `main`. GitHub Pages publishes `main:/docs`. Verify the public site and the corresponding Pages build after pushing.
- Read README.md for the project layout, preview, deployment, and rollback.
