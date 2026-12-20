// Builds a copy of the game for CrazyGames: dist/crazygames/ and dist/terrarum-crazygames.zip.
// CrazyGames runs the game from its own folder inside an iframe, so this copy:
//  - uses relative paths only (no "/..." paths that point at the root of their site)
//  - bundles the font instead of loading it from Google
//  - leaves out links that leave the game (About, Buy me a coffee), the Share
//    buttons (they post a playterrarum.com link), the Vercel analytics and the SEO tags.
// Run: npm run build:crazygames
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "dist", "crazygames");
const zip = path.join(root, "dist", "terrarum-crazygames.zip");
fs.rmSync(out, { recursive: true, force: true });
fs.rmSync(zip, { force: true });
fs.mkdirSync(path.join(out, "fonts"), { recursive: true });

for (const p of ["app.js", "vendor", "data", "flags", "bg-outlines.svg", "bg-outlines-tall.svg", "favicon.svg"]) {
  fs.cpSync(path.join(root, p), path.join(out, p), { recursive: true });
}

function must(text, from, to) {
  const next = text.replace(from, to);
  if (next === text) throw new Error("pattern not found: " + from);
  return next;
}

// index.html
let html = fs.readFileSync(path.join(root, "index.html"), "utf8");
html = must(html, /<script>\s*\/\* Best scores live[\s\S]*?<\/script>\n/, "");
html = must(html, /<meta name="claude:search"[^>]*>\n/, "");
html = must(html, /<link rel="canonical"[\s\S]*?<\/script>\n/, ""); // canonical, OG, Twitter, JSON-LD
html = must(html, /<link rel="preconnect"[\s\S]*?display=swap" rel="stylesheet">\n/, '<link rel="stylesheet" href="fonts/fonts.css">\n');
html = must(html, /<link rel="icon" href="\/favicon\.ico"[\s\S]*?<link rel="manifest"[^>]*>\n/, '<link rel="icon" href="favicon.svg" type="image/svg+xml">\n');
html = must(html, /<!-- Vercel Web Analytics[\s\S]*?speed-insights\/script\.js"><\/script>\n/, "");
html = must(html, '<a class="brand" href="/"><img src="/favicon.svg"', '<a class="brand" href="#" data-go="home"><img src="favicon.svg"');
html = must(html, /\s*<a href="\/about\/">About<\/a>/, "");
html = must(html, /<span><a href="\/about\/">About Terrarum<\/a>[^\n]*<\/span>/, "");
html = must(html, "</head>", "<style>#d-share,#t-share{display:none!important}</style>\n</head>");
html = html.replace(/(src|href)="\/(?!\/)/g, (m, a) => `${a}="`);
for (const bad of ["playterrarum", 'href="/', 'src="/', "buymeacoffee", "_vercel"]) {
  if (html.includes(bad)) throw new Error("index.html still contains " + bad);
}
fs.writeFileSync(path.join(out, "index.html"), html);

// styles.css
let css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
css = css.replace(/url\("\//g, 'url("');
if (/url\(["']?\//.test(css)) throw new Error("styles.css still has a root path");
fs.writeFileSync(path.join(out, "styles.css"), css);

// app.js must not link out either (Share text is hidden with its buttons).
const js = fs.readFileSync(path.join(out, "app.js"), "utf8");
if (/fetch\(["']\//.test(js) || /src = `\//.test(js)) throw new Error("app.js has a root path");

// Font: download the latin and latin-ext woff2 files and point the CSS at them.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36";
const fontCss = await (await fetch("https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@300;400;600;800&display=swap", { headers: { "User-Agent": UA } })).text();
const blocks = [...fontCss.matchAll(/\/\* ([\w-]+) \*\/\s*(@font-face\s*{[^}]*})/g)].filter((m) => m[1] === "latin" || m[1] === "latin-ext");
if (!blocks.length) throw new Error("could not read the font CSS");
let local = "", n = 0;
for (const [, subset, block] of blocks) {
  const url = block.match(/url\((https:[^)]+)\)/)[1];
  const name = `hanken-${block.match(/font-weight:\s*(\d+)/)[1]}-${subset}.woff2`;
  if (!fs.existsSync(path.join(out, "fonts", name))) {
    fs.writeFileSync(path.join(out, "fonts", name), Buffer.from(await (await fetch(url)).arrayBuffer()));
    n++;
  }
  local += `/* ${subset} */\n` + block.replace(url, name) + "\n";
}
fs.writeFileSync(path.join(out, "fonts", "fonts.css"), local);

execFileSync("zip", ["-qr", zip, "."], { cwd: out });
console.log(`built dist/crazygames (${n} font files) and ${path.relative(root, zip)} (${(fs.statSync(zip).size / 1048576).toFixed(1)} MB)`);
