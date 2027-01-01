# Repository collaboration rules

These instructions apply to GPT/Codex, Claude, and other coding agents across this repository.

## Branches and pull requests
- Read CONTRIBUTING.md before editing. Start from the latest remote main and inspect open PRs.
- Use a short-lived task branch: gpt/<task>, claude/<task> or gemini/<task>.
- Never push commits directly to main; never force-push main or a shared branch.
- If active work overlaps the same files or data contract, coordinate scope with the user before editing. Branches alone do not prevent logical conflicts.
- Submit a PR targeting main. Describe the resulting behavior, validation, and known limitations.
- Before merging, fetch the latest main, inspect intervening changes, resolve conflicts on the task branch, and repeat relevant checks.
- Merge only when the user's authorization covers the change and relevant checks pass.
- Verify GitHub Pages deployment after site changes; a merge alone is not evidence of publication.

## Site-specific checks
- Preserve film IDs, screening keys, user-provided synopses, runtimes, credits, and screening editions unless a change is explicitly requested.
- Keep localStorage key style-kaleidoscope-plan-v1 and existing saved selections and share-link compatibility.
- Wording rule for every agent (GPT, Claude, Gemini, …): never write 处女作 in any film text (synopsis, bio, honors, editorial, guide, UI). Always use 首作 (长片首作, 导演首作, 最佳首作奖), including when copying official festival copy. `tools/check-content.js` blocks it.
- Every film you add to any programme needs 2–3 mood tags in `moods`, chosen from the 10-word vocabulary in `shared/moods.js` (rules in CONTRIBUTING.md「口味标签」). `tools/check-moods.js` fails on untagged films; only events, `screeningParts`/`parts` composites and blind boxes are exempt.
- Director person ids & avatars: after adding films with new directors (or existing directors missing an avatar), run `node tools/assign-people.js` and commit `data/people.json` (rules in CONTRIBUTING.md「人物编号与导演页」; director pages are `#person-<id>`, code in `js/people.js`; a new id is linked from film pages automatically), AND proactively update missing director avatars in the same PR: find an unwatermarked portrait (prefer Wikimedia Commons with a free license; otherwise a verifiable public source with `site` + `src`), visually verify the person and framing, save a face-centered square progressive JPEG (≤320×320) at `people/<id>.jpg`, and add the sorted entry with exact `w`/`h` and `sq: 1` (or `2`) to `data/people-photos.json` (run `node tools/check-people.js` to verify). If no verifiable unwatermarked portrait exists online, leave the director with the initial fallback rather than guessing. Never change or reuse an existing person id; keep `dir` / `dirO` text in films as is. `tools/check-people.js` fails PR checks when a director has no id or a photo entry fails validation. After merge, the `Director pages auto update` workflow also assigns missing ids, fetches Commons photos for directors without one and commits them to main as github-actions[bot] (then republishes); don't hand-edit those bot commits, and hide a wrong photo via `hide` in `data/people-photos.json`.
- Distinguish awards, nominations, competition selections, and retrospective rankings accurately. Do not invent honors.
- Keep sources out of the public UI as requested; record research evidence in PR notes when factual changes require it.
- For UI changes, check desktop and narrow mobile layouts and the affected film, schedule, Gantt, and personal-plan routes.
- For personal-plan changes, check persistence, add/remove behavior, conflict detection, share/import links, PNG and ICS export as relevant.
- Gantt and personal itineraries must display cinema and auditorium. Film titles must display the screening edition; 笑傲江湖2：东方不败 is 4K修复.
- Do not claim checks ran unless they did. Document-only changes require diff and link review.
- When a user-facing feature ships, add a `news` entry at the top of data/guide.json and update the matching guide chapter (plus English in data/i18n/en.json). Guide edits go live on the site and mini-program without a mini-program upload.
