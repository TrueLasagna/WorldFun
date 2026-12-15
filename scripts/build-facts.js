// Builds data/facts.json: numbers for the Compare game, per playable country.
//
// Sources (downloaded into .cache/ on first run):
//   - World Bank population and GDP (current US$), via github.com/datasets
//   - CIA World Factbook (highest point, mean elevation, coastline, life
//     expectancy, capital coordinates), via github.com/factbook/factbook.json
//   - world-countries (area, land borders)
//
//   node scripts/build-facts.js
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const countries = require("world-countries");

const root = path.join(__dirname, "..");
const cache = path.join(root, ".cache");
fs.mkdirSync(cache, { recursive: true });

async function download(url, file) {
  const out = path.join(cache, file);
  if (!fs.existsSync(out)) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    fs.writeFileSync(out, Buffer.from(await r.arrayBuffer()));
  }
  return fs.readFileSync(out, "utf8");
}

// Latest value per country code from a World Bank CSV (Country Name,Country Code,Year,Value).
function latest(csv) {
  const out = {};
  for (const line of csv.split("\n").slice(1)) {
    const m = line.match(/,([A-Z0-9]{3}),(\d{4}),([\d.eE+-]+)\s*$/);
    if (!m) continue;
    const [, code, year, value] = m;
    if (!out[code] || +year > out[code].y) out[code] = { y: +year, v: +value };
  }
  return out;
}

const norm = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim().replace(/^the /, "");
const num = (t) => +String(t).replace(/,/g, "");
const ENT = { amp: "&", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ndash: "–", mdash: "—" };
const decode = (t) => t
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&([a-zA-Z])(acute|grave|circ|tilde|uml|ring|cedil|slash);/g, (_, l, k) =>
    (l + { acute: "\u0301", grave: "\u0300", circ: "\u0302", tilde: "\u0303", uml: "\u0308", ring: "\u030A", cedil: "\u0327", slash: "" }[k]).normalize("NFC")
      .replace(/^o$/, k === "slash" ? "ø" : "o").replace(/^O$/, k === "slash" ? "Ø" : "O"))
  .replace(/&([a-z]+);/g, (m, k) => ENT[k] ?? m);
// First line of a Factbook field, without notes or tags.
const text = (o) => (o && o.text ? decode(o.text.split(/<br\s*\/?>/i)[0].replace(/<[^>]+>/g, "")).trim() : "");

// "Mount Everest (highest peak in Asia ...) 8,849 m" -> ["Mount Everest", 8849]
function peak(t) {
  t = t.split(/;\s*note/i)[0];
  const m = [...t.matchAll(/(-?[\d,]+(?:\.\d+)?)(?: m\b|\s*$)/g)].filter((x) => /\d/.test(x[1])).pop();
  if (!m) return null;
  let name = t.slice(0, m.index).replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim().replace(/[;,:]$/, "").trim();
  if (!name || /^unnamed/i.test(name)) name = "an unnamed peak";
  return [name, num(m[1])];
}
// "39 55 N, 116 23 E" -> [39.92, 116.38]
function coords(t) {
  const m = t.match(/(\d+) (\d+) ([NS]), (\d+) (\d+) ([EW])/);
  if (!m) return null;
  const lat = (+m[1] + m[2] / 60) * (m[3] === "S" ? -1 : 1);
  const lon = (+m[4] + m[5] / 60) * (m[6] === "W" ? -1 : 1);
  return [Math.round(lat * 100) / 100, Math.round(lon * 100) / 100];
}

(async () => {
  const pop = latest(await download("https://raw.githubusercontent.com/datasets/population/main/data/population.csv", "population.csv"));
  const gdp = latest(await download("https://raw.githubusercontent.com/datasets/gdp/main/data/gdp.csv", "gdp.csv"));
  const fbDir = path.join(cache, "factbook");
  if (!fs.existsSync(fbDir)) execSync(`git clone -q --depth 1 https://github.com/factbook/factbook.json "${fbDir}"`);

  // Factbook files are named by FIPS code; match them to ISO codes by country name.
  const fbByName = {};
  for (const reg of fs.readdirSync(fbDir)) {
    const d = path.join(fbDir, reg);
    if (!fs.statSync(d).isDirectory() || ["meta", "oceans", "world", "antarctica", ".git"].includes(reg)) continue;
    for (const f of fs.readdirSync(d).filter((f) => f.endsWith(".json"))) {
      const j = JSON.parse(fs.readFileSync(path.join(d, f), "utf8"));
      const cn = (j.Government || {})["Country name"] || {};
      for (const k of ["conventional short form", "conventional long form", "local short form", "former"]) {
        const t = text(cn[k]);
        if (t && t !== "none") for (const n of t.split(/;|,/)) fbByName[norm(n)] ||= j;
      }
    }
  }

  const topo = JSON.parse(fs.readFileSync(path.join(root, "data/world.json"), "utf8"));
  const playable = Object.values(topo.objects)[0].geometries.filter((g) => g.properties.p);
  const ids = new Set(playable.map((g) => g.id));
  const byCca3 = new Map(countries.map((c) => [c.cca3 === "UNK" ? "XKX" : c.cca3, c]));
  const out = {};
  for (const g of playable) {
    const c = byCca3.get(g.id);
    const f = { a: c ? c.area : null };
    if (c) f.nb = c.borders.map((b) => (b === "UNK" ? "XKX" : b)).filter((b) => ids.has(b));
    if (pop[g.id]) { f.p = Math.round(pop[g.id].v); f.py = pop[g.id].y; }
    if (gdp[g.id]) { f.g = Math.round(gdp[g.id].v); f.gy = gdp[g.id].y; }
    const names = [g.properties.n, ...(c ? [c.name.common, c.name.official, ...c.altSpellings] : [])];
    const fb = names.map((n) => fbByName[norm(n)]).find(Boolean);
    if (fb) {
      const geo = fb.Geography || {};
      const el = geo.Elevation || {};
      const hp = peak(text(el["highest point"]));
      if (hp) f.hp = hp;
      const me = text(el["mean elevation"]).match(/(-?[\d,]+) m/);
      if (me) f.me = num(me[1]);
      const co = text(geo.Coastline).match(/([\d,.]+) km/);
      if (co) f.co = num(co[1]);
      const le = text(((fb["People and Society"] || {})["Life expectancy at birth"] || {})["total population"]).match(/([\d.]+) years/);
      if (le) f.le = +le[1];
      // More numbers for extra question types.
      const ps = fb["People and Society"] || {}, env = fb.Environment || {}, com = fb.Communications || {}, tr = fb.Transportation || {};
      const lu = (geo["Land use"] || env["Land use"] || {});
      const n1 = (o, re) => { const m = text(o).match(re); return m ? num(m[1]) : null; };
      const set = (k, v) => { if (v != null && isFinite(v)) f[k] = v; };
      set("ma", n1((ps["Median age"] || {}).total, /^([\d.]+) years/));
      set("fr", n1(ps["Total fertility rate"], /^([\d.]+) children/));
      set("fo", n1(lu.forest, /^([\d.]+)%/));
      set("ur", n1((ps.Urbanization || env.Urbanization || {})["urban population"], /^([\d.]+)% of total/));
      set("in", n1((com["Internet users"] || {})["percent of population"], /^([\d.]+)%/));
      set("ph", n1((com["Telephones - mobile cellular"] || {})["subscriptions per 100 inhabitants"], /^([\d,.]+)/));
      set("ap", n1(tr.Airports, /^([\d,]+)/));
      set("rw", n1((tr.Railways || {}).total, /^([\d,.]+) km/));
      set("al", n1((ps["Alcohol consumption per capita"] || {}).total, /^([\d.]+) liters/));
      set("sm", n1((ps["Tobacco use"] || {}).total, /^([\d.]+)%/));
      const co2 = text((env["Carbon dioxide emissions"] || {})["total emissions"]).match(/^([\d,.]+) (million|billion) metric/);
      if (co2) f.co2 = num(co2[1]) * (co2[2] === "billion" ? 1000 : 1);
      const cap = (fb.Government || {}).Capital || {};
      const xy = coords(text(cap["geographic coordinates"]));
      const capName = text(cap.name).split(/[;(]/)[0].trim();
      if (xy && capName) f.cap = [capName, ...xy];
      // Taiwan and a few others have no World Bank population.
      if (!f.p) {
        const t = text(((fb["People and Society"] || {}).Population || {}).total);
        const m = t.match(/^([\d,]+)/);
        if (m) { f.p = num(m[1]); f.py = +((t.match(/(\d{4}) est/) || [])[1] || 0); }
      }
    }
    out[g.id] = f;
  }
  fs.writeFileSync(path.join(root, "data/facts.json"), JSON.stringify(out));
  const missing = (k) => playable.filter((g) => out[g.id][k] == null).map((g) => g.id);
  for (const k of ["a", "p", "g", "hp", "me", "co", "le", "cap", "nb", "ma", "fr", "fo", "ur", "in", "ph", "ap", "rw", "al", "sm", "co2"]) console.log(k, "missing:", missing(k).join(" ") || "none");
})();
