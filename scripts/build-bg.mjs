// Builds bg-outlines.svg (wide screens) and bg-outlines-tall.svg (phones):
// faint dashed country outlines used as the background of every page.
//   node scripts/build-bg.mjs
import fs from "fs";
import * as d3 from "d3";
import * as topojson from "topojson-client";

const topo = JSON.parse(fs.readFileSync(new URL("../data/world.json", import.meta.url)));
const features = topojson.feature(topo, topo.objects.countries).features;
const byId = new Map(features.map((f) => [f.id, f]));
function mainPart(f) {
  if (f.geometry.type !== "MultiPolygon") return f.geometry;
  return f.geometry.coordinates.map((c) => ({ type: "Polygon", coordinates: c }))
    .sort((a, b) => d3.geoArea(b) - d3.geoArea(a))[0];
}
function fitFlat(shape, w, h) {
  const [lon, lat] = d3.geoCentroid(shape);
  const k = Math.cos((Math.max(-70, Math.min(70, lat)) * Math.PI) / 180);
  return d3.geoProjection((x, y) => [x * k, y]).rotate([-lon, 0]).fitExtent([[0, 0], [w, h]], shape);
}
// [country, x, y, width, height, rotation]
function svg(W, H, items) {
  const parts = items.map(([id, x, y, w, h, r]) => {
    const main = mainPart(byId.get(id));
    const d = d3.geoPath(fitFlat(main, w, h)).digits(1)(main);
    return `<path transform="translate(${x} ${y}) rotate(${r} ${w / 2} ${h / 2})" d="${d}"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">` +
    `<g fill="#8fd3ff" fill-opacity=".03" stroke="#8fd3ff" stroke-opacity=".16" stroke-width="1.5" stroke-dasharray="6 7" stroke-linejoin="round" vector-effect="non-scaling-stroke">` +
    parts.join("") + "</g></svg>";
}
fs.writeFileSync(new URL("../bg-outlines.svg", import.meta.url), svg(1600, 1000, [
  ["JPN", 1330, 30, 250, 330, 8], ["CHL", 30, 150, 120, 640, -6], ["ITA", 1380, 600, 190, 240, -10],
  ["MDG", 210, 760, 110, 190, 12], ["GBR", 230, 20, 130, 190, -4], ["NZL", 1150, 790, 150, 180, 6],
  ["ISL", 700, 900, 150, 90, -3], ["CUB", 620, 10, 260, 80, 4],
]));
fs.writeFileSync(new URL("../bg-outlines-tall.svg", import.meta.url), svg(800, 1600, [
  ["JPN", 560, 40, 220, 300, 8], ["CHL", 10, 260, 90, 560, -6], ["GBR", 120, 30, 120, 170, -4],
  ["ITA", 600, 700, 180, 220, -10], ["MDG", 640, 1250, 110, 190, 12], ["NZL", 40, 1180, 140, 170, 6],
  ["ISL", 330, 1460, 150, 90, -3],
]));
console.log("ok", fs.statSync(new URL("../bg-outlines.svg", import.meta.url)).size);
