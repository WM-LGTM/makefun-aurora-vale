# Aurora Vale — The Lantern Road

[![make.fun bounty](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/WM-LGTM/makefun-aurora-vale/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/WM-LGTM/makefun-aurora-vale/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)

A complete, original open-world adventure that plays offline in a desktop
browser from its own static files. One island, six biomes — pine forest,
meadow, mirror lake, lavender steps, desert temple and a snowbound crystal
spire — joined by the lantern road and ten named landmarks.

The aurora has gone dark. Talk to Mira in Lantern Village, gather the five
fallen aurora shards, light the three beacons, rout the thorn slimes,
thread the five sky gates in the wind-cart, and carry the Star Core north
to the Crystal Spire to bring the sky home. Then keep exploring: chests,
coins, eight villagers with something to say, a day/night cycle with
aurora nights, and a map (M) that matches the world.

## Play

```sh
node serve.ts   # then open http://localhost:8080
```

Or serve `game/` with any static HTTP server. No build step, no network
requests, no libraries — plain canvas and WebAudio synthesis.

## Controls

- **WASD / arrows** walk the vale, **Shift** sprint (stamina)
- **Space / click** swing your sword; hold the mouse to walk toward it
- **E** talk, open chests, light beacons, set the Star Core
- **F** ride / leave the wind-cart — roads are fastest, gates need speed
- **M** map of the lantern road with your golden route
- **P / Esc** pause, **R** restart, **N** sound on/off

## The world

- **10 landmarks** to discover: Lantern Village, Windmill Hill, Pinewatch
  Tower, Skybridge Gate, Crystal Spire, Mirror Lake, Sunken Temple,
  Lavender Steps, Lighthouse of Tides, Market of Bells
- **A five-part quest** with a quest card, compass, minimap and a golden
  route that always points at the next objective
- **Systems that reward the route**: road speed bonus, lake shallows that
  slow you, snow and sand underfoot, stamina, hearts, coins, chests,
  discovery rewards, slimes that chase and can be bowled over by a fast cart
- **Living vale**: villagers wander and chat, windmill sails turn, the
  lighthouse beam sweeps at night, beacons throw light pillars, petals and
  fireflies drift, birds cross, and the aurora ribbons return after dark

## Layout

- `game/index.html` — the page; loads the modules below, nothing external
- `game/src/world.js` — island, biomes, landmarks, roads, seeded scatter
- `game/src/render.js` — painterly canvas renderer, HUD, minimap, map
- `game/src/main.js` — game state, input, quest chain, NPC and slime AI
- `game/src/audio.js` — synthesised pentatonic music and sound effects
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to the
  output and writes `dossier.json` with `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game (village quest, map, aurora
  beacon night, wind-cart at the Sunken Temple)

Entered in the make.fun bounty
[Make the best open world game](https://make.fun/bounty/best-open-world-game-20261224-0000).
MIT licensed.
