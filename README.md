# Terrarum

Play at https://playterrarum.com

Geography games that run in the browser. No build step: it's a static site.

## Games

**Country Guesser**: pick a continent or the whole world, press Start, then click each country as it's named.
- Green: right on the first try
- Yellow: right on the second try
- Red: right on the third try, or missed (the answer flashes on the map)

Scroll or pinch to zoom; tiny countries get a round marker so they can be clicked.

**Flag Guesser**: pick a region and every flag from it is shown at once. A country is named; click its flag.
Same green / yellow / red scoring.

## Run locally

```bash
npm start
```

Then open http://localhost:3000.

## Map data

`data/world.json` is built from Natural Earth 1:50m boundaries ([world-atlas](https://github.com/topojson/world-atlas))
with names and continents from [world-countries](https://github.com/mledoze/countries).
Flags are from [flag-icons](https://github.com/lipis/flag-icons) (MIT). To rebuild it:

```bash
npm install && npm run build:data
```

## Daily Challenge

Eight countries a day, chosen from the date so everyone gets the same set.
Each one is highlighted on a map and the player types its name, with three
guesses (a first-letter hint after the second miss). Scoring is 3/2/1/0 per
country, 24 max. Progress is saved as you go, so it can be played once per day;
it resets at the player's local midnight. The end screen has a shareable result
(`Terrarum Daily #N 🌍 18/24` plus a row of coloured squares), stats and streaks.

Typed answers also accept other names (USA, UK, Burma, Ivory Coast…) from
`data/aliases.json`, built by `scripts/build-aliases.js`.
