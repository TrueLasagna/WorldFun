// Builds the colour globe icon (favicon.svg) from Natural Earth 1:110m land.
import fs from "fs";
import * as d3 from "d3";
import * as topojson from "topojson-client";

const land110 = JSON.parse(fs.readFileSync(new URL("../node_modules/world-atlas/land-110m.json", import.meta.url)));
const land = topojson.feature(land110, land110.objects.land);
// Full bleed: the globe touches the edges and the corners are solid, so Google's
// round crop in search results shows only the globe (transparent corners turn white).
const S = 64, R = 32;
const proj = d3.geoOrthographic().rotate([-15, -20]).scale(R).translate([S / 2, S / 2]).clipAngle(90).precision(0.5);
const path = d3.geoPath(proj);
const round = (d) => d.replace(/\d+\.\d+/g, (n) => (+n).toFixed(1));
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}">
<defs>
<radialGradient id="sea" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#4fb3ff"/><stop offset=".55" stop-color="#1867b8"/><stop offset="1" stop-color="#0a2f63"/></radialGradient>
<radialGradient id="shine" cx="35%" cy="28%" r="70%"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#001" stop-opacity=".35"/></radialGradient>
<clipPath id="c"><circle cx="32" cy="32" r="${R}"/></clipPath>
</defs>
<rect width="${S}" height="${S}" fill="#0a2f63"/>
<circle cx="32" cy="32" r="${R}" fill="url(#sea)"/>
<g clip-path="url(#c)"><path d="${round(path(land))}" fill="#3ccf7e" stroke="#1f8a52" stroke-width=".6" stroke-linejoin="round"/></g>
<circle cx="32" cy="32" r="${R}" fill="url(#shine)"/>
</svg>
`;
fs.writeFileSync(new URL("../favicon.svg", import.meta.url), svg);
console.log("favicon.svg", svg.length, "bytes");
