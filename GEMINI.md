# Gemini repository instructions

Read and follow AGENTS.md and CONTRIBUTING.md before making changes; they apply to Gemini exactly as to Claude and GPT.
Use a new gemini/<task> branch from the latest remote main for every task.
Inspect open PRs and coordinate overlapping changes. Never push directly to main.
Submit a pull request describing changes and actual validation results.
Wording rule: never write 处女作 in any film text; always use 首作 (长片首作, 导演首作, 最佳首作奖).
Director avatars: when adding films, run `node tools/assign-people.js` and also update missing director avatars (`people/<id>.jpg` + `data/people-photos.json`, visually verified square JPEG ≤320×320 with source/license) in the same PR.
