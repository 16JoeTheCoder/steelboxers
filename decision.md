# Decision Log

- Working title: IRON SWAY.
- Three.js primitive meshes are used for low-poly silhouettes; no external assets or CDN calls.
- Rapier is fixed at 1/120 s with 12 solver iterations and a rendering-independent simulation.
- Spherical joints are used for translation constraints; software PD assistance supplies capped balance torques and no unsupported spherical motors are assumed.
- Each robot uses its own 16-bit interaction membership with cross-robot collision enabled.
- Active ragdoll movement uses horizontal acceleration, pelvis height springing and stable orientation PD targets.
- The AI emits the same InputState interface as keyboard input and uses seeded reaction timers.
- Preset and derived stat implementation follows the supplied catalogue.
