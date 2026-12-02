# Progress Log

## 2026-11-30

- Scaffolded Vite/TypeScript/Three/Rapier project.
- Implemented typed parts, derived build stats, Rapier robot assembly and arena.
- Implemented active-ragdoll movement, physical attack hooks, damage, knockdown/get-up and AI input decisions.
- Implemented garage, HUD, renderer, keyboard input and match scoring.
- Build passes.
- 8 focused Vitest tests pass.
- Added fixed-seed preset balance script.
- Balance table currently reports Foundry at 100% across 6 direct wins; no preset threshold target is being falsified.
- Node types were added for scripts/build strictness.
- Browser smoke test passed title -> garage -> cage; no JavaScript errors.

## Known issues

- Real-browser play, screenshot and WebAudio have not yet been verified in this environment.
- Round-result and rematch presentation need final UX pass.
- Debug overlay and live tuning sliders remain to be completed.
