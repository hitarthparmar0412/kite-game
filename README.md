# Patang Pench (પતંગ પેચ)

A first-person 3D kite-fighting game that runs in the browser. Eight stages, real wind, and cuts decided by skill, never by luck.

## Run it

Any static file server works. There is no build step.

```sh
python3 -m http.server 8080
# open http://localhost:8080
```

## Controls

Two schemes, chosen in Settings. "Hand" is the default.

| Action | Mouse or touch (Hand) | Keyboard (Hand) | Steering ring |
|---|---|---|---|
| Pull the thread | Drag down | A, Space | Space or Pull |
| Let line out | Drag up | D, Shift | Shift or Let out |
| Flick the nose | Click or tap the left or right side | S, arrow keys | not needed |
| Steer | Drag sideways while pulling | flick, then pull | Ring, arrows, W A S D |
| Small tugs | Mouse wheel | | Mouse wheel |
| Look around | Right button or second finger | C to look ahead | Drag the view |
| Zoom | Left slider | Z, X | Left slider |

Shouts: 1 and 2. Change terrace: V. Pause: P or Esc. Mute: M.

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
