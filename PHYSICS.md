# Kite, dori and pech physics in Patang Pench

What the game simulates, where it lives in the code, and what it is based on. The solver runs 120 times a second and gives nearly the same flight at 30, 60 and 120 FPS.

## The kite

| Real behaviour | In the game |
|---|---|
| A flier controls a patang only through the thread. Loose thread lets the paper go flat and the nose turns. Tight thread bends the bow (dihedral) and the kite goes where the nose points. | Default "Real kite" control. You choose when to pull, not where to go. `Flyer.sub()` |
| Which way it turns is not the flier's choice. | The side comes from how the kite leans and from the gust. `Flyer.side()` |
| Tichki or thumki: short tugs move the nose round in steps. | Tap. `Flyer.tichki()` |
| A dive gets faster if you pull. Giving line saves it. | Same |
| Lift comes from the air pressing on the sail at an angle. | Plate force from the relative wind. |
| Kanni (bridle knot): towards the nose for light wind and more turning, towards the tail for strong wind. | Three kanni settings. |
| Too much wind bends the frame and control is lost. | Each kite has a wind limit. `bend` |

## The wind

About 15 to 35 km/h depending on the stage, with lulls. Stronger higher up, rough near the roofs, slowly changing direction, with gusts that travel across the city. The trees, cloths and smoke use the same gust as the kite.

## The dori

| Real behaviour | In the game |
|---|---|
| Thread only pulls, never pushes. It can go slack. | One-sided constraint with real slack. |
| Drag grows with thickness, length and the square of the wind. Long thread sags and lowers the kite. | Drag and weight on the kite, plus visible sag. |
| The firki runs because the kite pulls it. | Let-out speed follows tension, wind and firki type. |
| Too much tension snaps thread. | Holding red tension wears and breaks it. |

## The pech

Wear on a thread per second is the product of these. There is no random number in it. See `wear()`, `rub()` and `crossing()` in `js/kite.js`.

| Factor | Effect |
|---|---|
| Glass coating | Sharper dori cuts faster and wears faster |
| Sawing speed | The slip between two moving lines at their crossing angle, so two lines that both run out still cut. Two still threads do almost nothing |
| Tension, both sides | Tight thread bites and is easier to cut |
| Heat | Rubbing one spot warms it. Hot thread parts sooner and its glass goes dull. Moving thread cools |
| Crossing angle | Steep is fast, shallow is slow |
| Height | The thread on top bites harder, most of all with kheench |
| Move and place | On top: kheench. Below: dheel. A thread held still is sawn in one spot and loses |
| Hauling right up to the crossing | The other thread catches on your kite, so you must let out |

## What is a game choice, not proven physics

- How much each move wins by. Real fliers disagree about dheel against kheench.
- No source was found for real pench length, line length or drift speed.
- Kites are drawn larger than life so you can see them.
- The exact numbers. They were tuned so fights last a few seconds.
- While threads are crossed, the kite holds itself steady so the fight is about the thread.

## Sources

- [The Fighter Kite Book, David Gomberg](https://www.kiteplans.org/libros/fighter_kites/fighter_kites.pdf)
- [How to Fly a Kite, American Kitefliers Association](https://www.kite.org/wp-content/uploads/2020/11/howtoflyakite-revised.pdf)
- [Fighter kite, Wikipedia](https://en.wikipedia.org/wiki/Fighter_kite)
- [Kite control line equation, NASA](https://www.nasa.gov/aeronautics/aeronautics-stem/bga/control-line-eq/)
- [Line drag notes, Kitesite](https://www.kitesite.com.au/kiterecord/dyneema.html)
- [How a pech is won and lost, Basant Shop](https://basantshop.com/blog/kite-fighting-pech)
- [Wind forecast for Uttarayan 2025, DeshGujarat](https://deshgujarat.com/2025/01/13/wind-speed-and-weather-forecast-for-gujarat-during-uttaryan-as-per-imd/)
- [Kite fight over Kathmandu, Nepali Times](https://nepalitimes.com/kite-fight-over-kathmandu)
- [How to fly kites, Basant Gala](https://www.basantgala.com/article/how-to-fly-kites-learn-kite-flying-guide/)
