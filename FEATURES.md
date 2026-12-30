# Feature plan and status

Last updated: 30 December 2026

**Done** means it is in the pushed code. **In progress** means it is being built now. **Pending** means not started.

## Done

| Feature | Gap it fixes in other kite games |
|---|---|
| Clash rules based on sawing speed, tension, thread coating and wear, with no random numbers | Cuts feel random or automatic |
| "Why" message after every cut | Players don't know why they lost |
| Next stage opens the moment you hit the target, or after 3 failed tries | Stages stay locked |
| 8 playable stages, targets rising from 2 to 8 cuts | "Coming soon" slots, targets too hard |
| Full 3D old-city roofs, temple quarter, riverfront and new city | Flat photo backgrounds |
| Real sky scattering, volumetric clouds, haze, shadows, sunrise to night | Flat look |
| Look around by dragging, 3 terraces to stand on | Fixed viewpoint |
| Kite looting that repairs your thread | No looting |
| Dhol beats, wind and thread sounds, "Kai Po Che!" and "Lapet!" | No music or shouts |
| 8 kite designs, 3 thread types, practice mode | Little choice |
| Touch and keyboard controls, progress saved on the device | Login needed |
| No ads, no login | Ads interrupt play |
| Real wind: gusts that travel across the city, stronger wind higher up, slack and tight thread | Wind and control felt fake |
| Kite moved by real forces, plus a "Real" fighter-kite mode | Wind and control felt fake |
| Analog pull and let out, mouse wheel and gamepad input | Only simple buttons |
| Vibration, slow motion on a cut, combo counter | Cuts felt flat |
| Physics that behaves the same at 30, 60 and 120 FPS, automatic resolution, FPS counter in Settings | Stutter |
| Safer graphics start-up with clear help on screen | Desktop loading failure reported on 30 December |
| Sponsor banner and support link in `js/config.js` (off until you fill them in) | Earning |
| Runs from any static host, with no outside CDN for the 3D engine | Hosting |

## In progress

| Feature | Detail |
|---|---|
| Desktop loading fix on the owner's Mac | Two fixes pushed, waiting for confirmation |
| City reacts to wind | Trees, cloths, flags, smoke and dust move with the same gust as the kite |
| Fewer draw calls | For a steady 60 FPS on mid-range phones |

## Pending

| Feature | Notes |
|---|---|
| Test on real phones | Needed before sharing widely: one low-end Android, one iPhone |
| Friend sky on your own website | It works only on claude.ai today. A public site needs a small realtime server |
| Online leaderboard | Needs a backend such as Firebase |
| Android app | Wrap the web game, then Play Store testing |
| Rewarded ads | Optional only: watch one to get an extra kite. Never during play |
| Hindi and Gujarati menus | |
| More kites, tails and stages | |

## Launch and earning

| Step | When | Needs |
|---|---|---|
| Put the game live | Today | Switch on a web host for this repo |
| Sell sponsor slots to local shops | From today to 14 January (Uttarayan) | Sponsor slot finished |
| Submit to web game portals | This week | Developer accounts and payment details in your name |
| Apply for Google H5 game ads | After it is on your own domain | An approved AdSense account |
| Play Store release | After Uttarayan if your account is new and personal | Closed test with 12 testers for 14 days |
