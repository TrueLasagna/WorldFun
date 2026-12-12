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
