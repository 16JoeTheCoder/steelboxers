# IRON SWAY

A browser physics robot cage fighter built with Vite, TypeScript, Three.js and Rapier.

## Commands

```bash
npm install
npm run dev
npm run build
npm test
npm run balance
```

## Controls

W/A/S/D move, Shift sprint, J/K punches, U/I kicks, L tackle, H grab/release,
Space block, Q/E weave, R get up, Tab lock-on, arrow keys orbit, Esc pause,
and Backquote for the debug view.

## Adding a part

Add the typed entry to `src/data/parts.ts`. Derived mass, movement and stability
values are calculated in `src/sim/stats.ts`; each slot must remain assembled with
the existing attachment anchors.