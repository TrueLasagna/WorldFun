// Builds data/aliases.json: other names players may type for each playable
// country in the Daily Challenge (e.g. "USA", "Burma", "Ivory Coast").
// Run after build-data.js:  node scripts/build-aliases.js
const fs = require("fs");
const path = require("path");
const countries = require("world-countries");

const root = path.join(__dirname, "..");
const topo = JSON.parse(fs.readFileSync(path.join(root, "data/world.json"), "utf8"));
const playable = Object.values(topo.objects)[0].geometries.filter((g) => g.properties.p);

// Names people commonly use that the dataset leaves out.
const EXTRA = {
  USA: ["America", "United States of America", "USA", "US"],
  GBR: ["UK", "Britain", "Great Britain", "England", "Scotland", "Wales", "Northern Ireland"],
  NLD: ["Holland"],
  TUR: ["Turkey"],
  CZE: ["Czech Republic"],
  SWZ: ["Swaziland"],
  MKD: ["Macedonia"],
  TLS: ["East Timor"],
  CPV: ["Cabo Verde"],
  VAT: ["Vatican", "Holy See"],
  ARE: ["UAE", "Emirates"],
  MMR: ["Burma"],
  CIV: ["Cote d'Ivoire"],
  COD: ["DRC", "Congo-Kinshasa", "Democratic Republic of the Congo", "Congo"],
  COG: ["Congo-Brazzaville", "Congo"],
  KOR: ["Korea, South", "Republic of Korea"],
  PRK: ["Korea, North", "DPRK"],
  FSM: ["Federated States of Micronesia"],
  BIH: ["Bosnia"],
  STP: ["Sao Tome and Principe", "Sao Tome"],
  XKX: ["Kosovo"],
};

const byCca3 = new Map(countries.map((c) => [c.cca3, c]));
const latin = /^[\p{Script=Latin}\s\-'’.,()&]+$/u;
const out = {};
for (const g of playable) {
  const c = byCca3.get(g.id);
  const names = new Set(EXTRA[g.id] || []);
  if (c) {
    names.add(c.name.official);
    for (const a of c.altSpellings) if (a.length > 2 && latin.test(a)) names.add(a);
  }
  names.delete(g.properties.n);
  out[g.id] = [...names];
}
fs.writeFileSync(path.join(root, "data/aliases.json"), JSON.stringify(out));
console.log("aliases for", Object.keys(out).length, "countries");
