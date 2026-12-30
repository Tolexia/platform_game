# Newton's Worst Nightmare

A 2D platformer about falling the wrong way. Where the page prints in negative, gravity is reversed; portals keep your momentum. Twelve one-screen levels, and Newton to race.

**[Play](https://tolexia.github.io/platform_game/)** (keyboard or touch, English and French)

![The title screen, which is also the first level](./preview.png)

| Keys | |
|---|---|
| ← → or A D | run |
| ↑, W or Space | jump, hold to go higher |
| R | restart |
| N | watch Newton, then race him |
| Esc | levels |

## How it is made

Plain JavaScript modules and a 2D canvas: no dependency, no build step. The root of `main` is the published site.

- `src/sim.js` holds the whole game logic, without DOM or clock. It advances in fixed steps of 1/120 s and only uses arithmetic that every engine rounds alike, so the same inputs always give the same run.
- That makes a run tiny: a list of key changes. Ghosts are replays, and a challenge link carries a whole run in its hash, without a server.
- `tools/solver.js` searches the real simulation for a way through each level. Newton's ghost is its answer, slowed down to stay beatable.
- `src/levels.js` contains the levels as ASCII posters.

## Commands

Requires Node.js 22 or later.

```bash
npm start        # serve on http://127.0.0.1:4870
npm test         # physics, levels, links, saved data
npm run solve    # recompute Newton's runs after changing a level or the physics
```

The tests replay a solution of every level, check that a slower and weaker player can still finish it, and prove that the portal and gravity levels cannot be finished without their mechanic. When a physics change alters recorded runs, bump `PHYSICS_VERSION`.

## Credits

Fonts: [Archivo](https://github.com/Omnibus-Type/Archivo) and [Archivo Black](https://github.com/Omnibus-Type/ArchivoBlack) by Omnibus-Type, under the SIL Open Font License 1.1 (texts in `fonts/`). Graphics are drawn in code and sounds are synthesised.
