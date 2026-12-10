// Builds data/world.json: Natural Earth 1:50m country shapes (via world-atlas)
// tagged with a display name, a continent and whether the country is playable.
// Also copies the vendored browser libraries into vendor/.
const fs = require("fs");
const path = require("path");
const topojson = require("topojson-client");
const topo = JSON.parse(JSON.stringify(require("world-atlas/countries-50m.json")));
const wc = require("world-countries");

const root = path.join(__dirname, "..");
const byNum = Object.fromEntries(wc.filter((c) => c.ccn3).map((c) => [c.ccn3, c]));

// Shapes without an ISO number: fold into the country they belong to, or tag them.
const MERGE = { Somaliland: "706", "N. Cyprus": "196" };
const EXTRA = { Kosovo: { cca3: "XKX", cca2: "XK", name: "Kosovo", cont: "europe", play: true } };
// Not independent, but in most country quizzes.
const ALSO_PLAY = new Set(["TWN", "PSE"]);

function continentOf(c) {
  switch (c.region) {
    case "Africa": return "africa";
    case "Asia": return "asia";
    case "Europe": return "europe";
    case "Oceania": return "oceania";
    case "Americas": return c.subregion === "South America" ? "south-america" : "north-america";
    default: return null; // Antarctica
  }
}

const groups = new Map(); // key -> {geoms, props}
for (const g of topo.objects.countries.geometries) {
  const name = g.properties.name;
  let num = g.id ?? MERGE[name];
  let props;
  if (num && byNum[num]) {
    const c = byNum[num];
    props = {
      id: c.cca3,
      flag: c.cca2,
      name: c.name.common,
      cont: continentOf(c),
      play: c.independent === true || ALSO_PLAY.has(c.cca3),
    };
  } else if (EXTRA[name]) {
    const e = EXTRA[name];
    props = { id: e.cca3, flag: e.cca2, name: e.name, cont: e.cont, play: e.play };
  } else {
    props = { id: "X-" + name.replace(/\W+/g, ""), name, cont: null, play: false };
  }
  if (!groups.has(props.id)) groups.set(props.id, { geoms: [], props });
  groups.get(props.id).geoms.push(g);
}

const geometries = [];
for (const { geoms, props } of groups.values()) {
  const geom = geoms.length === 1 ? geoms[0] : topojson.mergeArcs(topo, geoms);
  geometries.push({
    type: geom.type,
    arcs: geom.arcs,
    id: props.id,
    properties: { n: props.name, c: props.cont, p: props.play ? 1 : 0, f: props.flag ? props.flag.toLowerCase() : null },
  });
}
topo.objects = { countries: { type: "GeometryCollection", geometries } };
delete topo.objects.land;

fs.writeFileSync(path.join(root, "data/world.json"), JSON.stringify(topo));

const counts = {};
for (const g of geometries) if (g.properties.p) counts[g.properties.c] = (counts[g.properties.c] || 0) + 1;
console.log("playable by continent:", counts, "total:", Object.values(counts).reduce((a, b) => a + b, 0));

fs.copyFileSync(path.join(root, "node_modules/d3/dist/d3.min.js"), path.join(root, "vendor/d3.min.js"));
fs.copyFileSync(
  path.join(root, "node_modules/topojson-client/dist/topojson-client.min.js"),
  path.join(root, "vendor/topojson-client.min.js")
);

// Flags (flag-icons, MIT) for every playable country.
const flagDir = path.join(root, "flags");
fs.rmSync(flagDir, { recursive: true, force: true });
fs.mkdirSync(flagDir);
for (const g of geometries) {
  if (!g.properties.p) continue;
  const src = path.join(root, "node_modules/flag-icons/flags/4x3", g.properties.f + ".svg");
  if (!fs.existsSync(src)) { console.warn("no flag for", g.properties.n); continue; }
  fs.copyFileSync(src, path.join(flagDir, g.properties.f + ".svg"));
}
