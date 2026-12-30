# Patang Pench (પતંગ પેચ)

A first-person 3D kite-fighting game that runs in the browser. Eight stages, real wind, and cuts decided by skill, never by luck.

## Run it

Any static file server works. There is no build step.

```sh
python3 -m http.server 8080
# open http://localhost:8080
```

## Controls

Mouse or touch only. The keyboard does not fly the kite (Esc pauses).

| Move | Mouse or touch |
|---|---|
| Kheench, pull | Hold and drag down |
| Dheel, let out | Hold and drag up |
| Tichki, turn the nose one step | Click or tap |
| Small tugs | Mouse wheel |
| Look around | Right button, or a second finger |
| Zoom | Slider on the left |

By default you cannot choose the kite's direction, just like a real patang: loose thread turns the nose, and a pull sends the kite where the nose points. "Easy hand" and "Steering ring" in Settings let you steer. See [PHYSICS.md](PHYSICS.md).

## How a cut is decided

Wear per second on a thread depends on the attacker's coating, the sawing speed between the two lines, the tension on both, and whether the thread is moving. A still, tight thread is sawn at one spot. A moving thread spreads the wear. See `wear()` in `js/kite.js`. It uses no random numbers.

## Files

| File | What it holds |
|---|---|
| `index.html` | Interface and menus |
| `js/main.js` | Game loop, rivals, input, saving |
| `js/kite.js` | Kites, thread, wind, flight physics, clash rules |
| `js/world.js` | The 3D city |
| `js/sky.js` | Atmosphere and volumetric clouds |
| `js/audio.js` | Sound, all made live in code |
| `js/stages.js` | Stage list, difficulty and light |
| `js/config.js` | Sponsor banner and support link (both off) |
| `vendor/three/` | three.js, bundled so no CDN is needed |
| `tex/` | Original surface textures |

Built with [three.js](https://threejs.org) (MIT).
