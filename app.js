{
  // ---------- Regions ----------
  // Continent views are flat maps fitted to a lon/lat box, with neighbours shown for context.
  const REGIONS = [
    { id: "world", color: "#ff5c8a", level: "Expert", name: "World", world: true },
    { id: "africa", color: "#ffb03a", level: "Hard", name: "Africa", center: [17, 2], lon: [-20, 52], lat: [-35, 37] },
    { id: "asia", color: "#ff6b5a", level: "Hard", name: "Asia", center: [88, 30], lon: [26, 146], lat: [-10, 55] },
    { id: "europe", color: "#7aa8ff", level: "Medium", name: "Europe", center: [14, 52], lon: [-24, 42], lat: [34, 70] },
    { id: "north-america", color: "#c08bff", level: "Medium", name: "North America", center: [-98, 42], lon: [-168, -55], lat: [8, 72] },
    { id: "south-america", color: "#3fd8a8", level: "Easy", name: "South America", center: [-60, -21], lon: [-82, -34], lat: [-55, 12] },
    { id: "oceania", color: "#4fd4ff", level: "Easy", name: "Oceania", center: [158, -18], lon: [112, 192], lat: [-47, 10] },
  ];
  const regionById = Object.fromEntries(REGIONS.map((r) => [r.id, r]));

  function makeProjection(region, w, h, pad = 12) {
    if (region.world) {
      return d3.geoNaturalEarth1().fitExtent([[pad, pad], [w - pad, h - pad]], { type: "Sphere" });
    }
    const pts = [];
    const [x0, x1] = region.lon, [y0, y1] = region.lat;
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
      pts.push([x0 + ((x1 - x0) * i) / 8, y0 + ((y1 - y0) * j) / 8]);
    }
    // Flat map: equirectangular with its standard parallel at the region's middle,
    // so lines of latitude and longitude are straight, shapes keep their true
    // proportions there, and the far north is not blown up.
    const k = Math.cos((region.center[1] * Math.PI) / 180);
    return d3.geoProjection((x, y) => [x * k, y])
      .rotate([-region.center[0], 0])
      .fitExtent([[pad, pad], [w - pad, h - pad]], { type: "MultiPoint", coordinates: pts });
  }

  const inRegion = (f, region) => f.properties.p === 1 && (region.world || f.properties.c === region.id);

  // ---------- Helpers ----------
  const $ = (id) => document.getElementById(id);
  const fmt = (ms, tenths) => {
    const s = ms / 1000, m = Math.floor(s / 60), r = s - m * 60;
    return `${m}:${(tenths ? r.toFixed(1) : Math.floor(r).toString()).padStart(tenths ? 4 : 2, "0")}`;
  };
  // Ask the browser to keep saved scores even when it is short on space.
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch {}
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  const shuffle = (a) => {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };

  function show(id) {
    document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === id));
    if (id !== "game") stopGame();
    if (id === "regions") renderRegions();
    if (id === "home") updateDailyCard();
    if (id !== "daily") clearInterval(dailyClock);
    if (id === "compare") window.scrollTo(0, 0);
    window.scrollTo(0, 0);
    // Every game has its own address (/compare/, /road-trip/ ...), kept in the address bar.
    const path = id === "regions" || id === "game" ? (mode === "flags" ? "/flag-guesser/" : "/country-guesser/") : PATHS[id];
    if (path && routing !== "none" && location.pathname !== path) {
      history[routing === "replace" ? "replaceState" : "pushState"](null, "", path);
    }
    if (path && TITLES[path]) document.title = TITLES[path];
    // The game pages carry a write-up of their game under it; show it only on that game.
    document.querySelectorAll(".game-info").forEach((a) => { a.style.display = a.dataset.path === location.pathname ? "" : "none"; });
  }
  const PATHS = { home: "/", daily: "/daily-challenge/", compare: "/compare/", trip: "/road-trip/" };
  // Tab titles, the same as each page's <title> (see scripts/build-seo-pages.js).
  const TITLES = {
    "/": "Terrarum: Free Geography Games | Map Quiz, Flag Quiz & Daily Challenge",
    "/country-guesser/": "Country Guesser: Free World Map Quiz of Every Country",
    "/flag-guesser/": "Flag Guesser: Free Flags of the World Quiz",
    "/daily-challenge/": "Daily Geography Challenge: A New Country Puzzle Every Day",
    "/compare/": "Compare Countries: Which Is Bigger? A Geography Comparison Game",
    "/road-trip/": "Road Trip: Connect Two Countries Over Land, a Geography Route Game"
  };
  // "push" adds a history entry, "replace" swaps the current one (first load), "none" leaves it (back/forward).
  let routing = "push";
  document.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => show(b.dataset.go)));

  // Which game is being played: "map" (Country Guesser) or "flags" (Flag Guesser).
  const MODES = { map: "Country Guesser", flags: "Flag Guesser" };
  let mode = "map";
  const bestKey = (regionId) => (mode === "map" ? "worldfun.best." : "worldfun.flags.best.") + regionId;
  document.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => {
    mode = b.dataset.mode;
    $("mode-title").textContent = MODES[mode];
    show("regions");
  }));

  let toastTimer;
  const flagSrc = (f) => (f && f.properties.f ? `/flags/${f.properties.f}.svg` : "");
  // Decoded flag images, loaded when a round starts so swapping flags is instant.
  const flagCache = new Map();
  function flagImg(f) {
    const src = flagSrc(f);
    if (!src) return null;
    let img = flagCache.get(src);
    if (!img) {
      img = new Image(); img.alt = ""; img.className = "flag"; img.src = src;
      img.decode().catch(() => {});
      flagCache.set(src, img);
    }
    return img;
  }
  function toast(text, kind = "", f = null, el = null) {
    const t = el || $("toast");
    t.textContent = text;
    if (flagSrc(f)) {
      const img = new Image(); img.className = "flag"; img.alt = ""; img.src = flagSrc(f);
      t.prepend(img);
    }
    t.className = "toast show " + kind;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.className = "toast"), 1600);
  }

  // ---------- Data ----------
  let features = [];
  let byId = new Map();
  const ready = fetch("/data/world.json")
    .then((r) => r.json())
    .then((topo) => {
      features = topojson.feature(topo, topo.objects.countries).features
        .filter((f) => f.id !== "ATA");
      byId = new Map(features.map((f) => [f.id, f]));
      $("loading").hidden = true;
    })
    .catch(() => { $("loading").textContent = "Could not load the map. Refresh to try again."; });

  // ---------- Spinning globe ----------
  // A light 1:110m world, so a full redraw each frame stays smooth.
  const EARTH_LAND = "#4c8a3b";
  const globeReady = fetch("/data/globe.json").then((r) => r.json()).then((topo) => {
    const groups = {};
    for (const f of topojson.feature(topo, topo.objects.countries).features) {
      (groups[f.properties.t] ||= []).push(f);
    }
    return Object.entries(groups).map(([t, fs]) => ({ t, geo: { type: "FeatureCollection", features: fs } }));
  });

  // Draws an orthographic globe on a canvas and turns it slowly while it is on screen.
  // With no colour the land is green; with one, all land takes that colour.
  function makeGlobe(canvas, tint) {
    const ctx = canvas.getContext("2d");
    const proj = d3.geoOrthographic().clipAngle(90).precision(0.6);
    const path = d3.geoPath(proj, ctx);
    const grat = d3.geoGraticule10();
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const glowColor = tint || "#8fd3ff";
    let land = [], raf = 0, lon = 75, last = 0, size = 0, dpr = 1;
    function resize() {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      size = Math.min(r.width, r.height);
      canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
      proj.scale(size / 2 / 1.14).translate([r.width / 2, r.height / 2]);
    }
    function draw() {
      if (size < 20) return; // hidden or not laid out yet
      const w = canvas.width / dpr, h = canvas.height / dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      proj.rotate([lon, -18]);
      const [cx, cy] = proj.translate(), r = proj.scale();
      // Atmosphere
      const glow = ctx.createRadialGradient(cx, cy, r * 0.92, cx, cy, r * 1.13);
      glow.addColorStop(0, glowColor + "66"); glow.addColorStop(1, glowColor + "00");
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, r * 1.13, 0, 7); ctx.fill();
      // Ocean
      const sea = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.05, cx, cy, r);
      sea.addColorStop(0, "#3b8fd4"); sea.addColorStop(0.55, "#145aa0"); sea.addColorStop(1, "#08295a");
      ctx.fillStyle = sea; ctx.beginPath(); path({ type: "Sphere" }); ctx.fill();
      if (tint) { ctx.strokeStyle = "#ffffff14"; ctx.lineWidth = 0.7; ctx.beginPath(); path(grat); ctx.stroke(); }
      // All land in one colour, filled as one shape so no seams show between countries
      ctx.fillStyle = tint || EARTH_LAND;
      ctx.beginPath();
      for (const g of land) path(g.geo);
      ctx.fill();
      // Sunlight from the upper left, darker toward the edge
      const shine = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.45, 0, cx, cy, r);
      shine.addColorStop(0, "#ffffff38"); shine.addColorStop(0.45, "#ffffff00"); shine.addColorStop(1, "#00061866");
      ctx.fillStyle = shine; ctx.beginPath(); path({ type: "Sphere" }); ctx.fill();
    }
    function frame(t) {
      // Cap the step so a dropped frame or a background tab doesn't make it jump.
      if (last) lon += Math.min(t - last, 50) * 0.01;
      last = t; draw();
      raf = requestAnimationFrame(frame);
    }
    const io = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf); last = 0;
      if (e.isIntersecting && !still) raf = requestAnimationFrame(frame); else if (e.isIntersecting) draw();
    });
    const ro = new ResizeObserver(() => { resize(); draw(); });
    globeReady.then((l) => { land = l; resize(); draw(); io.observe(canvas); ro.observe(canvas); });
  }

  // ---------- Region picker ----------
  function renderRegions() {
    const list = $("region-list");
    if (list.childElementCount) { updateBests(); return; }
    ready.then(() => {
      for (const region of REGIONS) {
        const n = features.filter((f) => inRegion(f, region)).length;
        const btn = document.createElement("button");
        btn.className = "region" + (region.world ? " world" : "");
        btn.style.setProperty("--c", region.color);
        const art = document.createElement("div"); art.className = "rmap";
        if (region.world) {
          const cv = document.createElement("canvas"); cv.setAttribute("aria-hidden", "true");
          art.append(cv);
        } else {
          const W = 320, H = 190;
          const path = d3.geoPath(makeProjection(region, W, H, 14));
          const s = d3.select(art).append("svg").attr("viewBox", `0 0 ${W} ${H}`)
            .attr("preserveAspectRatio", "xMidYMid slice").attr("aria-hidden", "true");
          s.append("path").attr("class", "grat").attr("d", path(d3.geoGraticule10()));
          s.selectAll(".l").data(features).join("path")
            .attr("d", path).attr("class", (f) => (inRegion(f, region) ? "l on" : "l"));
        }
        const info = document.createElement("div"); info.className = "rinfo";
        info.innerHTML = '<span class="rn"></span><span class="rc"><span class="cnt"></span><span class="lvl"></span></span>' +
          '<span class="rbar"><i></i></span><span class="rb"></span>';
        info.querySelector(".rn").textContent = region.name;
        info.querySelector(".cnt").textContent = `${n} countries`;
        info.querySelector(".lvl").textContent = region.level;
        info.dataset.region = region.id;
        btn.append(art, info);
        btn.addEventListener("click", () => startRegion(region.id));
        list.append(btn);
        if (region.world) makeGlobe(art.querySelector("canvas"), region.color);
      }
      updateBests();
    });
  }
  function updateBests() {
    document.querySelectorAll(".rinfo").forEach((el) => {
      const b = store.get(bestKey(el.dataset.region));
      el.querySelector(".rbar i").style.width = b ? `${Math.round((b.score / b.max) * 100)}%` : "0%";
      el.querySelector(".rb").textContent = b ? `Best ${b.score}/${b.max} in ${fmt(b.time)}` : "Not played yet";
      el.classList.toggle("played", !!b);
    });
  }

  // ---------- Game ----------
  const svg = d3.select("#map");
  const zoomLayer = svg.append("g");
  let game = null;
  let zoom, currentK = 1, dims = { w: 0, h: 0 };

  // practice: optional list of country ids to ask about (from a mistakes review).
  // The whole region is still shown, but only these are asked and no best score is saved.
  function startRegion(id, practice) {
    show("game");
    ready.then(() => {
      const region = regionById[id];
      const all = features.filter((f) => inRegion(f, region)).map((f) => f.id);
      const ids = practice && practice.length ? practice.slice() : all;
      for (const id of all) flagImg(byId.get(id));
      game = {
        region, all, practice: ids === all ? null : ids,
        order: shuffle(ids.slice()), total: ids.length, idx: 0, attempts: 0,
        results: new Map(), picks: new Map(), started: false, t0: 0, elapsed: 0, timer: null, locked: false,
      };
      $("start-title").textContent = region.name + (mode === "flags" ? " Flags" : " Map") + (game.practice ? ": Practice" : "");
      $("start-desc").textContent = game.practice
        ? `${ids.length} ${ids.length === 1 ? "country" : "countries"} you missed. Click Start to practise them.`
        : `${ids.length} countries. Click Start to get started.`;
      $("start-overlay").hidden = false;
      $("end-overlay").hidden = true;
      $("skip").hidden = true;
      $("prompt-name").textContent = region.name;
      $("mapwrap").dataset.mode = mode;
      if (mode === "map") drawMap(); else drawFlags();
      updateHud();
    });
  }

  function drawMap() {
    const box = $("mapwrap").getBoundingClientRect();
    const w = Math.max(300, Math.round(box.width)), h = Math.max(300, Math.round(box.height));
    dims = { w, h };
    svg.attr("viewBox", `0 0 ${w} ${h}`);
    const proj = makeProjection(game.region, w, h, Math.min(w, h) * 0.03);
    const path = d3.geoPath(proj);
    zoomLayer.selectAll("*").remove();

    zoomLayer.append("path").attr("class", "graticule").attr("d", path(d3.geoGraticule10()));
    if (game.region.world) zoomLayer.append("path").attr("class", "sphere").attr("d", path({ type: "Sphere" }));

    zoomLayer.append("g").selectAll("path").data(features, (f) => f.id).join("path")
      .attr("d", path)
      .attr("data-id", (f) => f.id)
      .attr("class", (f) => "c" + (inRegion(f, game.region) ? " play" : ""))
      .on("click", (ev, f) => onPick(f.id));

    // Very small countries get a round marker so they can be tapped.
    const tiny = features.filter((f) => inRegion(f, game.region) && path.area(f) < 60).map((f) => {
      const p = proj(d3.geoCentroid(f));
      return p && { f, x: p[0], y: p[1], area: path.area(f) };
    }).filter(Boolean);
    zoomLayer.append("g").selectAll("circle").data(tiny).join("circle")
      .attr("class", "dot").attr("data-id", (d) => d.f.id)
      .attr("cx", (d) => d.x).attr("cy", (d) => d.y)
      .on("click", (ev, d) => onPick(d.f.id));
    zoomLayer.append("g").attr("class", "rings");

    game.path = path;
    game.proj = proj;
    restyle();

    zoom = d3.zoom().scaleExtent([1, 40]).translateExtent([[0, 0], [w, h]]).clickDistance(6)
      .on("zoom", (ev) => {
        currentK = ev.transform.k;
        zoomLayer.attr("transform", ev.transform);
        sizeDots();
      });
    svg.call(zoom).on("dblclick.zoom", null);
    svg.call(zoom.transform, d3.zoomIdentity);
  }

  function sizeDots() {
    const k = currentK;
    zoomLayer.selectAll(".dot")
      .attr("r", 6 / k)
      // Hide the marker once the country itself is big enough to click.
      .attr("display", (d) => (d.area * k * k > 250 ? "none" : null));
    zoomLayer.selectAll(".ring").attr("r", function () { return +this.dataset.r / Math.sqrt(k); });
  }

  // ---------- Label that follows the mouse ----------
  // "Click on <country> <flag>" next to the pointer (no flag in Flag Guesser), so you don't
  // have to look up at the top bar. Mouse only; touch screens don't need it.
  let tipX = 0, tipY = 0, tipOver = false;
  function showTip() {
    const tip = $("cursor-tip");
    const on = tipOver && game && game.started && !game.locked && game.idx < game.order.length;
    tip.hidden = !on;
    if (!on) return;
    const box = $("mapwrap").getBoundingClientRect();
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let x = tipX + 18, y = tipY + 18;
    if (x + w > box.width - 8) x = tipX - w - 12; // flip left near the right edge
    if (y + h > box.height - 8) y = tipY - h - 12; // flip up near the bottom
    tip.style.transform = `translate(${Math.max(4, x)}px, ${Math.max(4, y)}px)`;
  }
  $("mapwrap").addEventListener("pointermove", (ev) => {
    if (ev.pointerType !== "mouse") return;
    const box = $("mapwrap").getBoundingClientRect();
    tipX = ev.clientX - box.left; tipY = ev.clientY - box.top; tipOver = true;
    showTip();
  });
  $("mapwrap").addEventListener("pointerleave", () => { tipOver = false; showTip(); });

  // ---------- Flag grid ----------
  function drawFlags() {
    const grid = $("flaggrid");
    grid.textContent = "";
    // Shuffle separately from the question order so the grid gives nothing away.
    for (const id of shuffle(game.all.slice())) {
      const f = byId.get(id);
      const b = document.createElement("button");
      b.className = "fl"; b.dataset.id = id;
      b.setAttribute("aria-label", "Flag");
      const img = new Image(); img.alt = ""; img.src = flagSrc(f); img.draggable = false;
      const name = document.createElement("span"); name.className = "fn"; name.textContent = f.properties.n;
      b.append(img, name);
      b.addEventListener("click", () => onPick(id));
      grid.append(b);
    }
    sizeFlags();
    restyle();
  }
  // Pick a flag width so the whole set fits on screen when it can.
  function sizeFlags() {
    const grid = $("flaggrid");
    const box = $("mapwrap").getBoundingClientRect();
    dims = { w: box.width, h: box.height };
    const n = grid.childElementCount || 1;
    const w = box.width - 32, h = box.height - 32;
    let best = 48;
    for (let fw = 260; fw >= 48; fw -= 2) {
      const cols = Math.max(1, Math.floor((w + 36) / (fw + 36)));
      const rows = Math.ceil(n / cols);
      if (rows * (fw * 0.75 + 36) <= h) { best = fw; break; }
    }
    grid.style.setProperty("--fw", best + "px");
  }

  // Apply colours from game state to every shape.
  function restyle() {
    d3.selectAll("#map .c.play, #map .dot, #flaggrid .fl").each(function () {
      const id = this.dataset.id;
      const r = game.results.get(id);
      this.classList.toggle("done", !!r);
      this.classList.toggle("idle", !game.started);
      this.classList.remove("s1", "s2", "s3");
      if (r) this.classList.add("s" + Math.min(r, 3));
    });
  }

  function shapes(id) { return d3.selectAll(`#map [data-id="${CSS.escape(id)}"], #flaggrid [data-id="${CSS.escape(id)}"]`); }

  function onPick(id) {
    if (!game || !game.started || game.locked) return;
    const f = byId.get(id);
    if (!f || !inRegion(f, game.region)) {
      toast(f && f.properties.p ? `${f.properties.n} is not in ${game.region.name}` : "That's not one of the countries here", "bad");
      return;
    }
    if (game.results.has(id)) { toast(`${f.properties.n} is done already`); return; }
    const target = game.order[game.idx];
    if (id === target) {
      const r = game.attempts + 1;
      game.results.set(id, r);
      toast(r === 1 ? `${f.properties.n}. First try!` : `${f.properties.n}. Got it`, "good", f);
      restyle();
      next();
      return;
    }
    game.attempts++;
    if (!game.picks.has(target)) game.picks.set(target, []);
    game.picks.get(target).push(id);
    const wrong = shapes(id).classed("wrong", false);
    void (wrong.node() && wrong.node().getBoundingClientRect()); // restart the shake
    wrong.classed("wrong", true);
    setTimeout(() => wrong.classed("wrong", false), 700);
    if (game.attempts >= 3) {
      miss(`Nope, that's ${f.properties.n}. The answer was ${byId.get(target).properties.n}`);
    } else {
      toast(`Nope, that's ${mode === "flags" ? "the flag of " : ""}${f.properties.n}. ${3 - game.attempts} ${3 - game.attempts === 1 ? "try" : "tries"} left`, "bad", f);
      updateHud();
    }
  }

  // Out of tries (or skipped): mark red, point at the answer, then move on.
  function miss(message) {
    const target = game.order[game.idx];
    const tf = byId.get(target);
    game.results.set(target, 4);
    game.locked = true;
    showTip();
    restyle();
    toast(message, "bad", tf);
    const s = shapes(target).classed("reveal", true);
    let ring = null;
    if (mode === "map") {
      const [[x0, y0], [x1, y1]] = game.path.bounds(byId.get(target));
      const r = Math.max(14, Math.hypot(x1 - x0, y1 - y0) / 2 + 10);
      ring = zoomLayer.select(".rings").append("circle").attr("class", "ring")
        .attr("cx", (x0 + x1) / 2).attr("cy", (y0 + y1) / 2).attr("data-r", r);
      sizeDots();
    } else {
      s.node().scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
    updateHud();
    const g = game;
    setTimeout(() => {
      s.classed("reveal", false);
      if (ring) ring.remove();
      if (game !== g) return; // restarted or left meanwhile
      game.locked = false;
      next();
    }, 2200);
  }

  function next() {
    game.idx++;
    game.attempts = 0;
    if (game.idx >= game.order.length) finish();
    updateHud();
  }

  function updateHud() {
    if (!game) return;
    const done = game.idx >= game.order.length;
    if (game.started && !done) {
      const tf = byId.get(game.order[game.idx]);
      $("prompt-name").textContent = tf.properties.n;
      // Swap in the already-decoded image so the flag changes with the name.
      const img = flagImg(tf);
      const old = $("prompt-flag");
      if (img && img !== old) { old.replaceWith(img); img.id = "prompt-flag"; }
      $("prompt-flag").hidden = mode === "flags" || !img;
      $("tip-name").textContent = tf.properties.n;
      // No flag in Flag Guesser: it would give the answer away.
      $("tip-flag").replaceChildren(...(img && mode === "map" ? [img.cloneNode()] : []));
      $("tip-flag").firstChild && $("tip-flag").firstChild.removeAttribute("id");
    } else {
      $("prompt-flag").hidden = true;
    }
    showTip();
    $("progress").textContent = `${Math.min(game.idx, game.total)} / ${game.total}`;
    let g = 0, y = 0, r = 0;
    for (const v of game.results.values()) v === 1 ? g++ : v === 2 ? y++ : r++;
    $("n-g").textContent = g; $("n-y").textContent = y; $("n-r").textContent = r;
    return { g, y, r };
  }

  function tick() {
    game.elapsed = performance.now() - game.t0;
    $("timer").textContent = fmt(game.elapsed);
  }

  $("start").addEventListener("click", () => {
    if (!game) return;
    game.started = true;
    game.t0 = performance.now();
    game.timer = setInterval(tick, 200);
    $("start-overlay").hidden = true;
    $("skip").hidden = false;
    restyle();
    updateHud();
  });

  $("skip").addEventListener("click", () => {
    if (!game || !game.started || game.locked || game.idx >= game.order.length) return;
    miss(`Skipped. That was ${byId.get(game.order[game.idx]).properties.n}`);
  });

  function finish() {
    clearInterval(game.timer);
    tick();
    game.started = false;
    $("skip").hidden = true;
    $("prompt-name").textContent = "All done!";
    updateHud();
    const vals = [...game.results.values()];
    const score = vals.reduce((s, v) => s + (v === 1 ? 3 : v === 2 ? 2 : v === 3 ? 1 : 0), 0);
    const max = game.total * 3;
    $("end-time").textContent = fmt(game.elapsed, true);
    $("end-score").textContent = `Score: ${score} of ${max} points`;
    if (game.practice) {
      const first = vals.filter((v) => v === 1).length;
      $("end-best").textContent = `Practice round: ${first} of ${game.total} right on the first try.`;
    } else {
      const key = bestKey(game.region.id);
      const best = store.get(key);
      const better = !best || score > best.score || (score === best.score && game.elapsed < best.time);
      if (better) store.set(key, { score, max, time: Math.round(game.elapsed) });
      $("end-best").textContent = better
        ? (best ? "New personal best!" : "Your first run here. That's the score to beat.")
        : `Personal best: ${best.score} points in ${fmt(best.time)}`;
    }
    renderReview();
    const g = game;
    setTimeout(() => { if (game === g) $("end-overlay").hidden = false; }, 600);
  }

  // Mistakes review: every country not found on the first try, worst first,
  // with what was clicked instead, and a button to practise just those.
  const TRY_LABEL = { 2: "2nd try", 3: "3rd try", 4: "Missed" };
  function renderReview() {
    const misses = game.order.filter((id) => (game.results.get(id) || 4) > 1)
      .sort((a, b) => (game.results.get(b) || 4) - (game.results.get(a) || 4)
        || byId.get(a).properties.n.localeCompare(byId.get(b).properties.n));
    game.misses = misses;
    const list = $("review-list");
    list.textContent = "";
    $("review").hidden = false;
    if (!misses.length) {
      $("review-title").textContent = "No mistakes. Every country on the first try!";
      $("practice").hidden = true;
      $("again").className = "primary";
      return;
    }
    $("review-title").textContent = `Review your mistakes (${misses.length})`;
    for (const id of misses) {
      const f = byId.get(id);
      const r = game.results.get(id) || 4;
      const li = document.createElement("li");
      li.className = "rv s" + Math.min(r, 3);
      const img = new Image(); img.alt = ""; img.className = "flag"; img.src = flagSrc(f);
      const text = document.createElement("span"); text.className = "rv-text";
      const name = document.createElement("b"); name.textContent = f.properties.n;
      text.append(name);
      const picked = [...new Set(game.picks.get(id) || [])].map((p) => byId.get(p).properties.n);
      if (picked.length) {
        const sub = document.createElement("small");
        sub.textContent = (mode === "flags" ? "You picked the flag of " : "You clicked ") + picked.join(", ");
        text.append(sub);
      }
      const tag = document.createElement("span"); tag.className = "rv-tag"; tag.textContent = TRY_LABEL[r];
      li.append(img, text, tag);
      list.append(li);
    }
    $("practice").hidden = false;
    $("again").className = "ghost";
    $("practice").textContent = `Practice ${misses.length === 1 ? "this one" : `these ${misses.length}`}`;
  }

  function stopGame() {
    if (game) clearInterval(game.timer);
    game = null;
    $("timer").textContent = "0:00";
  }

  $("quit").addEventListener("click", () => show("regions"));
  $("again").addEventListener("click", () => startRegion(game.region.id));
  $("practice").addEventListener("click", () => startRegion(game.region.id, game.misses));
  // Start the same region over: new order, clock back to zero.
  $("restart").addEventListener("click", () => {
    if (!game) return;
    const id = game.region.id, practice = game.practice;
    stopGame();
    startRegion(id, practice);
  });
  $("zin").addEventListener("click", () => svg.transition().duration(250).call(zoom.scaleBy, 1.6));
  $("zout").addEventListener("click", () => svg.transition().duration(250).call(zoom.scaleBy, 1 / 1.6));
  $("zreset").addEventListener("click", () => svg.transition().duration(300).call(zoom.transform, d3.zoomIdentity));

  // Redraw at the new size; colours come back from game state.
  let resizeTimer;
  new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!game || !$("game").classList.contains("active")) return;
      const box = $("mapwrap").getBoundingClientRect();
      if (Math.abs(box.width - dims.w) > 2 || Math.abs(box.height - dims.h) > 2) {
        if (mode === "map") drawMap(); else sizeFlags();
      }
    }, 150);
  }).observe($("mapwrap"));

  // ---------- Daily Challenge ----------
  // Eight countries a day, the same for everyone on the same date. Each one is
  // highlighted on a map and the player types its name, with three guesses.
  // Progress is saved as you go, so it can only be played once per day.
  const DAILY_LAUNCH = Date.UTC(2026, 11, 13); // challenge #1
  const DAILY_COUNT = 8, DAILY_TRIES = 3;
  const DAILY_KEY = "worldfun.daily", DAILY_STATS = "worldfun.daily.stats";
  const DAILY_EMOJI = { 1: "🟩", 2: "🟨", 3: "🟧", 4: "🟥" };
  const DAILY_TAG = { 1: "1st try", 2: "2nd try", 3: "3rd try", 4: "Missed" };
  let daily = null, dailyClock = null, dailyIndex = null, dailyDims = { w: 0, h: 0 };

  function today(now = new Date()) {
    const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
    const date = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    return { date, no: Math.round((Date.UTC(y, m, d) - DAILY_LAUNCH) / 864e5) + 1 };
  }
  // Seeded random numbers, so a date always gives the same countries.
  function seeded(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = h >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Countries big enough to see (2,000 km² and up), at most 3 from one continent.
  function dailyCountries(date) {
    const rand = seeded("terrarum-daily-" + date);
    const pool = features.filter((f) => f.properties.p && d3.geoArea(f) * 6371 * 6371 >= 2000).map((f) => f.id).sort();
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const picked = [], perCont = {};
    for (const id of pool) {
      const c = byId.get(id).properties.c;
      if ((perCont[c] || 0) >= 3) continue;
      perCont[c] = (perCont[c] || 0) + 1;
      picked.push(id);
      if (picked.length === DAILY_COUNT) break;
    }
    return picked;
  }

  // ---- Typed answers: names, other names, and suggestions ----
  const norm = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim().replace(/^the /, "");
  const aliasesReady = fetch("/data/aliases.json").then((r) => r.json()).catch(() => ({}));
  function buildIndex(aliases) {
    const list = [];
    for (const f of features) {
      if (!f.properties.p) continue;
      list.push({ key: norm(f.properties.n), label: f.properties.n, id: f.id });
      for (const a of aliases[f.id] || []) list.push({ key: norm(a), label: f.properties.n, id: f.id, alias: a });
    }
    return list;
  }
  // Every country the text names exactly ("Congo" names two).
  function resolve(text) {
    const q = norm(text);
    return q ? [...new Set(dailyIndex.filter((e) => e.key === q).map((e) => e.id))] : [];
  }
  function suggest(text) {
    const q = norm(text);
    if (!q) return [];
    const best = new Map();
    for (const e of dailyIndex) {
      let rank;
      if (e.key === q) rank = 0;
      else if (e.key.startsWith(q)) rank = 1;
      else if (e.key.includes(" " + q)) rank = 2;
      else if (q.length > 2 && !e.alias && e.key.includes(q)) rank = 3;
      else continue;
      if (e.alias) rank += 0.5;
      const cur = best.get(e.id);
      if (!cur || rank < cur.rank) best.set(e.id, { ...e, rank });
    }
    return [...best.values()].sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label)).slice(0, 6);
  }

  // ---- Saved state ----
  function loadDaily() {
    const t = today();
    const saved = store.get(DAILY_KEY);
    if (saved && saved.date === t.date && Array.isArray(saved.ids)) return saved;
    return { date: t.date, no: t.no, ids: dailyCountries(t.date), idx: 0, guesses: [], results: [], done: false };
  }
  const saveDaily = () => store.set(DAILY_KEY, daily);
  const dailyScore = (d) => d.results.reduce((s, r) => s + (r === 1 ? 3 : r === 2 ? 2 : r === 3 ? 1 : 0), 0);

  function updateDailyCard() {
    const t = today();
    $("daily-no").textContent = `#${t.no}`;
    const saved = store.get(DAILY_KEY);
    $("nav-daily-no").textContent = `#${t.no}`;
    const card = $("daily-open");
    card.classList.remove("played");
    if (saved && saved.date === t.date && saved.done) {
      card.classList.add("played");
      $("daily-desc").textContent = `You scored ${dailyScore(saved)} of ${DAILY_COUNT * 3} today. Tap to see your result and share it.`;
      $("daily-status").textContent = `Done ✓ ${dailyScore(saved)}/${DAILY_COUNT * 3}`;
      $("cta-daily").textContent = "See today's result";
    } else if (saved && saved.date === t.date && saved.results.length) {
      $("daily-desc").textContent = `${saved.results.filter((r) => r).length} of ${DAILY_COUNT} done. Pick up where you left off.`;
      $("daily-status").textContent = "Continue →";
      $("cta-daily").textContent = "Continue today's challenge";
    } else {
      $("daily-desc").textContent = `Each one is highlighted on the map. Type its name, with three guesses. A new set every day, the same for everyone.`;
      $("daily-status").textContent = "Play now →";
      $("cta-daily").textContent = "Play today's challenge";
    }
  }

  function openDaily() {
    show("daily");
    Promise.all([ready, aliasesReady]).then(([, aliases]) => {
      $("d-loading").hidden = true;
      if (!dailyIndex) dailyIndex = buildIndex(aliases);
      daily = loadDaily();
      if (daily.done) { drawDaily(); renderDailyEnd(); } else renderDailyStep();
    });
  }
  $("daily-open").addEventListener("click", openDaily);
  $("cta-daily").addEventListener("click", openDaily);
  $("nav-daily").addEventListener("click", openDaily);

  // ---- The map ----
  const dsvg = d3.select("#dmap");
  const dLayer = dsvg.append("g");
  const dzoom = d3.zoom().scaleExtent([0.5, 16]).clickDistance(6).on("zoom", (ev) => dLayer.attr("transform", ev.transform));
  dsvg.call(dzoom);
  function mainPart(f) {
    if (f.geometry.type !== "MultiPolygon") return f;
    let best = null, area = -1;
    for (const coordinates of f.geometry.coordinates) {
      const g = { type: "Polygon", coordinates };
      const a = d3.geoArea(g);
      if (a > area) { area = a; best = g; }
    }
    return best;
  }
  function drawDaily() {
    const box = $("d-wrap").getBoundingClientRect();
    const w = Math.max(300, Math.round(box.width)), h = Math.max(300, Math.round(box.height));
    dailyDims = { w, h };
    dsvg.attr("viewBox", `0 0 ${w} ${h}`);
    const i = Math.min(daily.idx, daily.ids.length - 1);
    const target = byId.get(daily.ids[i]);
    const main = mainPart(target);
    const [lon, lat] = d3.geoCentroid(main);
    const k = Math.cos((Math.max(-70, Math.min(70, lat)) * Math.PI) / 180);
    const proj = d3.geoProjection((x, y) => [x * k, y]).rotate([-lon, 0]).precision(0.3);
    const path = d3.geoPath(proj);
    // Fit the country into the middle of the space above the answer panel,
    // but always show at least ~14° of longitude so small countries have neighbours.
    const panel = daily.done ? 0 : $("d-form").offsetHeight + 24;
    const top = 8, ah = Math.max(140, h - panel - top);
    proj.fitExtent([[w * 0.3, top + ah * 0.24], [w * 0.7, top + ah * 0.76]], main);
    const scale = Math.min(proj.scale(), w / (k * 14 * Math.PI / 180));
    proj.scale(scale).translate([0, 0]);
    const [[x0, y0], [x1, y1]] = path.bounds(main);
    proj.translate([w / 2 - (x0 + x1) / 2, top + ah / 2 - (y0 + y1) / 2]);

    dLayer.selectAll("*").remove();
    dLayer.append("path").attr("class", "graticule").attr("d", path(d3.geoGraticule10()));
    const guessed = new Set(daily.guesses[i] || []);
    const r = daily.results[i];
    dLayer.append("g").selectAll("path").data(features).join("path")
      .attr("d", path)
      .attr("class", (f) => {
        if (f.id === target.id) return "c target" + (r ? " s" + Math.min(r, 4) : "");
        return "c" + (guessed.has(f.id) ? " guessed" : "");
      });
    // Small countries get a ring so they can be spotted.
    if (path.area(target) < 400) {
      const [[a0, b0], [a1, b1]] = path.bounds(target);
      dLayer.append("circle").attr("class", "ring")
        .attr("cx", (a0 + a1) / 2).attr("cy", (b0 + b1) / 2)
        .attr("r", Math.max(18, Math.hypot(a1 - a0, b1 - b0) / 2 + 12));
    }
    dsvg.call(dzoom.transform, d3.zoomIdentity);
  }
  $("d-zin").addEventListener("click", () => dsvg.transition().duration(250).call(dzoom.scaleBy, 1.6));
  $("d-zout").addEventListener("click", () => dsvg.transition().duration(250).call(dzoom.scaleBy, 1 / 1.6));
  $("d-zreset").addEventListener("click", () => dsvg.transition().duration(300).call(dzoom.transform, d3.zoomIdentity));

  // ---- One country at a time ----
  function renderDots() {
    $("d-dots").replaceChildren(...daily.ids.map((id, n) => {
      const dot = document.createElement("i");
      const r = daily.results[n];
      dot.className = r ? "r" + r : n === daily.idx ? "now" : "";
      return dot;
    }));
  }
  function flagChip(f) {
    const img = new Image(); img.alt = ""; img.className = "flag"; img.src = flagSrc(f);
    return img;
  }
  function renderDailyStep() {
    $("d-end").hidden = true;
    $("d-form").hidden = false;
    const i = daily.idx, target = byId.get(daily.ids[i]);
    const g = daily.guesses[i] || [];
    const r = daily.results[i];
    $("d-title").textContent = `Daily Challenge #${daily.no}`;
    $("d-step").textContent = `Country ${i + 1} of ${DAILY_COUNT}`;
    renderDots();
    $("d-guesses").replaceChildren(...g.filter((id) => id !== target.id).map((id) => {
      const c = document.createElement("span");
      c.className = "d-chip";
      c.textContent = "✗ " + byId.get(id).properties.n;
      return c;
    }));
    const answered = !!r;
    $("d-inputrow").hidden = answered;
    $("d-meta").hidden = answered;
    $("d-next").hidden = !answered;
    $("d-answer").hidden = !answered;
    if (answered) {
      const ok = r < 4;
      $("d-answer").className = "d-answer " + (ok ? "ok" : "bad");
      const label = document.createElement("span");
      label.textContent = ok ? (r === 1 ? "Correct, first try! " : "Correct! ") : "It was ";
      const name = document.createElement("b"); name.textContent = target.properties.n;
      $("d-answer").replaceChildren(label, flagChip(target), name);
      $("d-next").textContent = i + 1 >= DAILY_COUNT ? "See your results →" : "Next country →";
    } else {
      const left = DAILY_TRIES - g.length;
      $("d-left").textContent = `${left} ${left === 1 ? "guess" : "guesses"} left` +
        (g.length >= 2 ? ` · Hint: starts with “${target.properties.n[0]}”` : "");
      $("d-input").value = "";
      closeSugg();
    }
    drawDaily();
    if (answered) $("d-next").focus({ preventScroll: true });
    else if (matchMedia("(pointer: fine)").matches) $("d-input").focus({ preventScroll: true });
  }

  function guess(ids) {
    const i = daily.idx, target = daily.ids[i];
    if (daily.results[i]) return;
    const g = (daily.guesses[i] ||= []);
    const id = ids.includes(target) ? target : ids[0];
    if (g.includes(id)) { toast(`You already guessed ${byId.get(id).properties.n}`, "bad", null, $("d-toast")); return; }
    g.push(id);
    if (id === target) daily.results[i] = g.length;
    else if (g.length >= DAILY_TRIES) daily.results[i] = 4;
    else toast(`Not ${byId.get(id).properties.n}`, "bad", null, $("d-toast"));
    saveDaily();
    renderDailyStep();
  }
  $("d-giveup").addEventListener("click", () => {
    if (!daily || daily.results[daily.idx]) return;
    daily.results[daily.idx] = 4;
    saveDaily();
    renderDailyStep();
  });
  $("d-next").addEventListener("click", () => {
    daily.idx++;
    if (daily.idx >= DAILY_COUNT) { daily.idx = DAILY_COUNT - 1; finishDaily(); return; }
    saveDaily();
    renderDailyStep();
  });

  // ---- Suggestions under the text box ----
  let sugg = [], suggAt = 0;
  function closeSugg() { sugg = []; $("d-sugg").hidden = true; $("d-input").setAttribute("aria-expanded", "false"); }
  function renderSugg() {
    const ul = $("d-sugg");
    if (!sugg.length) { closeSugg(); return; }
    ul.replaceChildren(...sugg.map((e, n) => {
      const li = document.createElement("li");
      li.setAttribute("role", "option");
      li.className = n === suggAt ? "on" : "";
      li.textContent = e.label;
      if (e.alias && e.rank >= 0.5) {
        const small = document.createElement("small"); small.textContent = e.alias;
        li.append(small);
      }
      li.addEventListener("pointerdown", (ev) => { ev.preventDefault(); guess([e.id]); });
      return li;
    }));
    ul.hidden = false;
    $("d-input").setAttribute("aria-expanded", "true");
  }
  $("d-input").addEventListener("input", () => { sugg = suggest($("d-input").value); suggAt = 0; renderSugg(); });
  $("d-input").addEventListener("keydown", (ev) => {
    if (!sugg.length) return;
    if (ev.key === "ArrowDown") { suggAt = (suggAt + 1) % sugg.length; renderSugg(); ev.preventDefault(); }
    else if (ev.key === "ArrowUp") { suggAt = (suggAt - 1 + sugg.length) % sugg.length; renderSugg(); ev.preventDefault(); }
    else if (ev.key === "Escape") closeSugg();
  });
  $("d-input").addEventListener("blur", () => setTimeout(closeSugg, 100));
  $("d-form").addEventListener("submit", (ev) => {
    ev.preventDefault();
    if (!daily || daily.results[daily.idx]) return;
    const text = $("d-input").value;
    if (sugg.length) { guess([sugg[suggAt].id]); return; }
    const ids = resolve(text);
    if (ids.length) { guess(ids); return; }
    const s = suggest(text);
    if (s.length === 1) { guess([s[0].id]); return; }
    toast(text.trim() ? "Pick a country from the list" : "Type a country name", "bad", null, $("d-toast"));
    $("d-input").focus();
  });

  // ---- Results ----
  function finishDaily() {
    if (!daily.done) {
      daily.done = true;
      const st = store.get(DAILY_STATS) || { played: 0, points: 0, streak: 0, best: 0, lastNo: 0 };
      st.played++;
      st.points += dailyScore(daily);
      st.streak = st.lastNo === daily.no - 1 ? st.streak + 1 : 1;
      st.best = Math.max(st.best, st.streak);
      st.lastNo = daily.no;
      store.set(DAILY_STATS, st);
    }
    saveDaily();
    renderDots();
    $("d-step").textContent = "Finished";
    drawDaily();
    renderDailyEnd();
  }
  function shareText() {
    const emoji = daily.results.map((r) => DAILY_EMOJI[r] || "⬜").join("");
    return `Terrarum Daily #${daily.no} 🌍 ${dailyScore(daily)}/${DAILY_COUNT * 3}\n${emoji}\nhttps://www.playterrarum.com/daily-challenge/`;
  }
  function renderDailyEnd() {
    $("d-form").hidden = true;
    $("d-title").textContent = `Daily Challenge #${daily.no}`;
    $("d-step").textContent = "Finished";
    renderDots();
    const score = dailyScore(daily), max = DAILY_COUNT * 3;
    const dateLabel = new Date(daily.date + "T12:00").toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
    $("d-end-no").textContent = `Daily Challenge #${daily.no} · ${dateLabel}`;
    $("d-end-score").textContent = `${score} / ${max}`;
    $("d-end-emoji").textContent = daily.results.map((r) => DAILY_EMOJI[r] || "⬜").join("");
    $("d-end-msg").textContent = score === max ? "Perfect! Every country on the first try."
      : score >= 18 ? "Great geography. Well played!"
      : score >= 12 ? "Nice work. See you tomorrow."
      : "A tough one today. Try again tomorrow.";
    $("d-end-list").replaceChildren(...daily.ids.map((id, n) => {
      const f = byId.get(id), r = daily.results[n] || 4;
      const li = document.createElement("li");
      li.className = "rv s" + r;
      const text = document.createElement("span"); text.className = "rv-text";
      const name = document.createElement("b"); name.textContent = f.properties.n;
      text.append(name);
      const wrong = (daily.guesses[n] || []).filter((g) => g !== id).map((g) => byId.get(g).properties.n);
      if (wrong.length) { const sub = document.createElement("small"); sub.textContent = "You guessed " + wrong.join(", "); text.append(sub); }
      const tag = document.createElement("span"); tag.className = "rv-tag"; tag.textContent = DAILY_TAG[r];
      li.append(flagChip(f), text, tag);
      return li;
    }));
    const st = store.get(DAILY_STATS) || { played: 0, points: 0, streak: 0, best: 0 };
    $("d-st-played").textContent = st.played;
    $("d-st-avg").textContent = st.played ? Math.round(st.points / st.played) : 0;
    $("d-st-streak").textContent = st.streak;
    $("d-st-best").textContent = st.best;
    $("d-share").textContent = "Share result";
    $("d-end").hidden = false;
    startCountdown();
  }
  $("d-share").addEventListener("click", async () => {
    const text = shareText();
    const done = (label) => { $("d-share").textContent = label; setTimeout(() => ($("d-share").textContent = "Share result"), 2000); };
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text);
      done("Copied! Paste it anywhere");
    } catch (e) {
      if (e && e.name === "AbortError") return;
      const ta = document.createElement("textarea");
      ta.value = text; document.body.append(ta); ta.select();
      try { document.execCommand("copy"); done("Copied! Paste it anywhere"); } catch { done("Couldn't copy"); }
      ta.remove();
    }
  });
  function startCountdown() {
    clearInterval(dailyClock);
    const tickDaily = () => {
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const s = Math.max(0, Math.round((next - now) / 1000));
      $("d-countdown").textContent = [s / 3600, (s % 3600) / 60, s % 60].map((v) => String(Math.floor(v)).padStart(2, "0")).join(":");
      if (today().date !== daily.date) { clearInterval(dailyClock); openDaily(); }
    };
    tickDaily();
    dailyClock = setInterval(tickDaily, 1000);
  }

  new ResizeObserver(() => {
    if (!daily || !$("daily").classList.contains("active")) return;
    const box = $("d-wrap").getBoundingClientRect();
    if (Math.abs(box.width - dailyDims.w) > 2 || Math.abs(box.height - dailyDims.h) > 2) drawDaily();
  }).observe($("d-wrap"));

  updateDailyCard();

  // ---------- Home page art ----------
  // A flat projection fitted around one shape (or a set of shapes).
  function fitFlat(shape, w, h, pad) {
    const [lon, lat] = d3.geoCentroid(shape);
    const k = Math.cos((Math.max(-70, Math.min(70, lat)) * Math.PI) / 180);
    return d3.geoProjection((x, y) => [x * k, y]).rotate([-lon, 0]).fitExtent([[pad, pad], [w - pad, h - pad]], shape);
  }
  function outline(svgEl, f, w, h, pad = 6) {
    const main = mainPart(f);
    const path = d3.geoPath(fitFlat(main, w, h, pad));
    d3.select(svgEl).attr("viewBox", `0 0 ${w} ${h}`).append("path").attr("d", path(main));
  }

  // The hero map: every country outlined; one at a time lights up as a quiz.
  let heroTimer = null, heroLit = null;
  const heroPool = () => features.filter((f) => f.properties.p && d3.geoArea(f) * 6371 * 6371 > 150000);
  function drawHeroMap() {
    const el = $("hero-map");
    const box = el.getBoundingClientRect();
    if (box.width < 50) return;
    const w = Math.round(box.width), h = Math.round(box.height);
    const proj = d3.geoNaturalEarth1().fitExtent([[2, 2], [w - 2, h - 2]], { type: "Sphere" });
    const path = d3.geoPath(proj);
    const m = d3.select(el).attr("viewBox", `0 0 ${w} ${h}`);
    m.selectAll("*").remove();
    m.append("path").attr("class", "hm-sphere").attr("d", path({ type: "Sphere" }));
    m.append("path").attr("class", "hm-grat").attr("d", path(d3.geoGraticule10()));
    m.append("g").selectAll("path").data(features).join("path")
      .attr("class", "hm").attr("data-id", (f) => f.id).attr("d", path);
    el._proj = proj; el._w = w; el._h = h;
  }
  function heroStep() {
    const el = $("hero-map"), q = $("hero-quiz");
    if (!el._proj || document.hidden || !$("home").classList.contains("active")) return;
    const pool = heroPool();
    let f;
    do { f = pool[Math.floor(Math.random() * pool.length)]; } while (pool.length > 1 && f === heroLit);
    // The previous answer stays faintly marked while the next one lights up.
    d3.select(el).selectAll(".hm.was").classed("was", false);
    d3.select(el).selectAll(".hm.lit").classed("lit", false).classed("was", true);
    d3.select(el).select(`.hm[data-id="${CSS.escape(f.id)}"]`).classed("lit", true).raise();
    heroLit = f;
    const [x, y] = el._proj(d3.geoCentroid(mainPart(f)));
    const r = el.getBoundingClientRect();
    q.style.left = (x / el._w) * r.width + "px";
    q.style.top = (y / el._h) * r.height + "px";
    q.classList.add("show");
    q.classList.remove("answer");
    const img = new Image(); img.className = "flag"; img.alt = ""; img.src = flagSrc(f);
    const name = document.createElement("span"); name.textContent = f.properties.n;
    $("hero-quiz-a").replaceChildren(img, name);
    setTimeout(() => { if (heroLit === f) q.classList.add("answer"); }, 1300);
  }

  // Game card art and continent tiles.
  const ICONIC = ["ITA", "JPN", "AUS", "IND", "MEX", "GBR", "NZL", "EGY", "BRA", "ISL", "MDG", "TUR", "ARG", "THA"];
  const CARD_FLAGS = ["jp", "br", "ca", "za", "kr", "gb", "in", "mx", "se", "ke", "ar", "np", "it", "au", "gr", "ng"];
  function drawHomeArt() {
    // Daily card: a few mystery countries scattered, one big one behind the "?".
    const picks = shuffle(ICONIC.slice()).slice(0, 4);
    const boxes = [[150, 120, 250, 280, 0], [10, 250, 140, 150, -8], [190, 0, 150, 120, 6], [40, 70, 110, 120, 10]];
    const dart = d3.select("#daily-art").attr("viewBox", "0 0 400 400");
    dart.selectAll("*").remove();
    picks.forEach((id, n) => {
      const f = byId.get(id);
      if (!f) return;
      const [x, y, w, h, r] = boxes[n], main = mainPart(f);
      dart.append("g").attr("transform", `translate(${x},${y}) rotate(${r} ${w / 2} ${h / 2})`)
        .attr("class", n ? "small" : "big")
        .append("path").attr("d", d3.geoPath(fitFlat(main, w, h, 6))(main));
    });
    // Country Guesser: Europe with one country found
    const eu = regionById.europe, W = 400, H = 400;
    const path = d3.geoPath(makeProjection(eu, W, H, 0));
    const ma = d3.select("#map-art").attr("viewBox", `0 0 ${W} ${H}`).attr("preserveAspectRatio", "xMidYMid slice");
    ma.append("path").attr("class", "ma-g").attr("d", path(d3.geoGraticule10()));
    ma.selectAll(".ma").data(features.filter((f) => inRegion(f, eu) || f.properties.c === "asia" || f.properties.c === "africa"))
      .join("path").attr("class", (f) => "ma" + (f.id === "FRA" ? " on" : "")).attr("d", path);
    $("flag-art").replaceChildren(...CARD_FLAGS.map((c) => { const i = new Image(); i.alt = ""; i.src = `/flags/${c}.svg`; i.loading = "lazy"; return i; }));
    // One tile per region, with Map and Flags buttons
    const grid = $("cont-grid");
    if (grid) for (const region of REGIONS) {
      const n = features.filter((f) => inRegion(f, region)).length;
      const tile = document.createElement("div");
      tile.className = "cont"; tile.style.setProperty("--c", region.color);
      const W2 = 240, H2 = 130;
      const p2 = d3.geoPath(makeProjection(region, W2, H2, 8));
      const sv = d3.select(tile).append("svg").attr("viewBox", `0 0 ${W2} ${H2}`).attr("aria-hidden", "true");
      sv.selectAll("path").data(features)
        .join("path").attr("class", (f) => "cl" + (inRegion(f, region) ? " on" : "")).attr("d", p2);
      const body = document.createElement("div"); body.className = "cont-body";
      const name = document.createElement("span"); name.className = "cont-name"; name.textContent = region.name;
      const small = document.createElement("small"); small.textContent = `${n} countries · ${region.level}`;
      name.append(small);
      const btns = document.createElement("div"); btns.className = "cont-btns";
      for (const [m, label] of [["map", "Map"], ["flags", "Flags"]]) {
        const b = document.createElement("button");
        b.textContent = label;
        b.setAttribute("aria-label", `${region.name} ${label === "Map" ? "map quiz" : "flag quiz"}`);
        b.addEventListener("click", () => { mode = m; $("mode-title").textContent = MODES[mode]; startRegion(region.id); });
        btns.append(b);
      }
      body.append(name, btns);
      tile.append(body);
      grid.append(tile);
    }
  }
  ready.then(() => {
    drawHeroMap();
    drawHomeArt();
    heroStep();
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduce) heroTimer = setInterval(heroStep, 3200);
    let t;
    new ResizeObserver(() => { clearTimeout(t); t = setTimeout(() => { drawHeroMap(); heroLit = null; heroStep(); }, 200); }).observe($("hero-map"));
  });
  // Countdown to the next Daily Challenge on the home card.
  setInterval(() => {
    if (!$("home").classList.contains("active")) return;
    const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const sec = Math.max(0, Math.round((next - now) / 1000));
    $("home-countdown").textContent = [sec / 3600, (sec % 3600) / 60, sec % 60].map((v) => String(Math.floor(v)).padStart(2, "0")).join(":");
    if ($("daily-no").textContent !== `#${today().no}`) updateDailyCard();
  }, 1000);

  // ---------- Compare ----------
  // Two countries and one question (bigger? more people? higher mountain?).
  // Pick one, then both numbers are shown with a fact. 10 questions a round.
  const CMP_ROUND = 10, CMP_BEST = "worldfun.compare.best";
  let facts = null, cmp = null;
  const factsReady = () => (facts ? Promise.resolve(facts)
    : fetch("/data/facts.json").then((r) => r.json()).then((d) => (facts = d)));

  const nf = (v, d = 0) => v.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
  function bigNum(v) {
    if (v >= 1e12) return nf(v / 1e12, 1) + " trillion";
    if (v >= 1e9) return nf(v / 1e9, v >= 1e10 ? 0 : 1) + " billion";
    if (v >= 1e6) return nf(v / 1e6, v >= 1e7 ? 0 : 1) + " million";
    if (v >= 1e4) return nf(Math.round(v / 1000) * 1000);
    return nf(Math.round(v));
  }
  const times = (r) => (r >= 10 ? nf(Math.round(r)) : r >= 2 ? nf(r, 1).replace(/\.0$/, "") : nf(r, 1)) + "×";
  // Names that take "the" in a sentence: "bigger than the Philippines".
  const THE = new Set(["PHL", "NLD", "USA", "GBR", "BHS", "GMB", "MDV", "MHL", "SLB", "COM", "SYC", "CAF", "DOM", "ARE", "COG", "COD"]);
  const nameOf = (id) => (THE.has(id) ? "the " : "") + byId.get(id).properties.n;
  const plain = (id) => byId.get(id).properties.n;
  const poss = (n) => n + (n.endsWith("s") ? "’" : "’s");
  const capFirst = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const ns = (lat) => `${nf(Math.abs(lat), 1)}°${lat >= 0 ? "N" : "S"}`;

  // Each question type: how to read the number, how big a gap makes a fair
  // question (so rounding or data age never flips the answer), and how to say it.
  const CMP_CATS = [
    { id: "area", grp: "size", sub: "Total area, land and water", icon: "📏", label: "Size", q: "Which country is bigger?", get: (f) => f.a, ratio: 1.2,
      show: (v) => `${bigNum(v)} km²`, fact: (w, l, r) => `${w} is about ${times(r)} the size of ${l}.` },
    { id: "pop", grp: "people", sub: "People living there, 2025", icon: "👥", label: "Population", q: "Which country has more people?", get: (f) => f.p, ratio: 1.25,
      show: (v) => `${bigNum(v)} people`, fact: (w, l, r) => `${w} has about ${times(r)} as many people as ${l}.` },
    { id: "gdp", grp: "money", sub: "Total GDP in US dollars, 2025", icon: "💰", label: "Economy", q: "Which country has the bigger economy?", get: (f) => f.g, ratio: 1.3,
      show: (v) => `$${bigNum(v)} GDP`, fact: (w, l, r) => `${poss(w)} economy is about ${times(r)} the size of ${poss(l)}.` },
    { id: "gdppc", grp: "money", sub: "GDP per person in US dollars, 2025", icon: "💵", label: "Wealth", q: "Which country is richer per person?", get: (f) => (f.g && f.p ? f.g / f.p : null), ratio: 1.3,
      show: (v) => `$${nf(Math.round(v / 100) * 100)} per person`, fact: (w, l, r) => `GDP per person in ${w} is about ${times(r)} that of ${l}.` },
    { id: "dens", grp: "people", sub: "People per square kilometre", icon: "🏙️", label: "Crowding", q: "Which country is more crowded?", get: (f) => (f.p && f.a ? f.p / f.a : null), ratio: 1.3,
      show: (v) => `${v >= 10 ? nf(Math.round(v)) : nf(v, 1)} people per km²`, fact: (w, l, r) => `${w} fits about ${times(r)} as many people into each km² as ${l}.` },
    { id: "hp", grp: "height", sub: "The highest point above sea level", icon: "🏔️", label: "Mountains", q: "Which country has the higher mountain?", get: (f) => (f.hp ? f.hp[1] : null), diff: 300,
      show: (v, f) => `${f.hp[0]} · ${nf(v)} m`, detail: true,
      fact: (w, l, d, fw, fl) => `${fw.hp[0]} in ${w} stands ${nf(d)} m higher than ${fl.hp[0]}, the top of ${l}.` },
    { id: "me", grp: "height", sub: "Average height of the land above sea level", icon: "⛰️", label: "Elevation", q: "Which country sits higher on average?", get: (f) => f.me, diff: 150,
      show: (v) => `${nf(v)} m on average`, fact: (w, l, d) => `On average, the land in ${w} is ${nf(d)} m higher above sea level than in ${l}.` },
    { id: "co", grp: "size", sub: "Length of the sea coast", icon: "🌊", label: "Coastline", q: "Which country has the longer coastline?", get: (f) => f.co, ratio: 1.5, zeroOk: true,
      show: (v) => (v === 0 ? "Landlocked, no coast" : `${bigNum(v)} km of coast`),
      fact: (w, l, r, fw, fl) => (fl.co === 0 ? `${l} is landlocked: it has no coastline at all.` : `${poss(w)} coastline is about ${times(r)} as long as ${poss(l)}.`) },
    { id: "le", grp: "health", sub: "Average life expectancy at birth", icon: "❤️", label: "Life expectancy", q: "Where do people live longer?", get: (f) => f.le, diff: 3,
      show: (v) => `${nf(v, 1)} years`, fact: (w, l, d) => `People in ${w} live about ${nf(d, 1)} years longer on average than in ${l}.` },
    { id: "nb", grp: "size", sub: "Countries it shares a land border with", icon: "🗺️", label: "Neighbours", q: "Which country has more neighbours?", get: (f) => (f.nb ? f.nb.length : null), diff: 2,
      show: (v) => (v === 0 ? "No land borders" : `Borders ${v} ${v === 1 ? "country" : "countries"}`),
      fact: (w, l, d, fw, fl) => `${w} shares a land border with ${fw.nb.length} countries${fl.nb.length ? `, ${l} with ${fl.nb.length}` : `, while ${l} has none`}.` },
    { id: "cap", grp: "place", sub: "Distance of the capital from the equator, going north", icon: "🧭", label: "Capitals", q: "Whose capital city is further north?", get: (f) => (f.cap ? f.cap[1] : null), diff: 3,
      show: (v, f) => `${f.cap[0]} · ${ns(v)}`, detail: true,
      fact: (w, l, d, fw, fl) => `${fw.cap[0]} is about ${nf(Math.round((d * 111) / 10) * 10)} km further north than ${fl.cap[0]}.` },
    { id: "ma", grp: "health", sub: "Median age of the population", icon: "🎂", label: "Age", q: "Whose population is older?", get: (f) => f.ma, diff: 4,
      show: (v) => `Median age ${nf(v, 1)}`, fact: (w, l, d, fw, fl) => `Half the people in ${w} are older than ${nf(fw.ma, 0)}; in ${l} the middle age is ${nf(fl.ma, 0)}.` },
    { id: "fr", grp: "people", sub: "Average number of children per woman", icon: "👶", label: "Families", q: "Where do families have more children?", get: (f) => f.fr, diff: 0.6,
      show: (v) => `${nf(v, 1)} children per woman`, fact: (w, l, d) => `Women in ${w} have about ${nf(d, 1)} more children on average than in ${l}.` },
    { id: "fo", grp: "nature", sub: "Share of the land covered by forest", icon: "🌳", label: "Forests", q: "Which country is more covered in forest?", get: (f) => f.fo, diff: 12,
      show: (v) => `${nf(v, 0)}% forest`, fact: (w, l, d, fw, fl) => `About ${nf(fw.fo, 0)}% of ${w} is forest, against ${nf(fl.fo, 0)}% of ${l}.` },
    { id: "ur", grp: "people", sub: "Share of people living in towns and cities", icon: "🏘️", label: "Cities", q: "Where do more people live in cities?", get: (f) => f.ur, diff: 12,
      show: (v) => `${nf(v, 0)}% in cities`, fact: (w, l, d, fw, fl) => `${nf(fw.ur, 0)}% of people in ${w} live in towns and cities, against ${nf(fl.ur, 0)}% in ${l}.` },
    { id: "in", grp: "tech", sub: "Share of people who use the internet", icon: "🌐", label: "Internet", q: "Where are more people online?", get: (f) => f.in, diff: 12,
      show: (v) => `${nf(v, 0)}% online`, fact: (w, l, d, fw, fl) => `${nf(fw.in, 0)}% of people in ${w} use the internet, against ${nf(fl.in, 0)}% in ${l}.` },
    { id: "ph", grp: "tech", sub: "Mobile phone subscriptions per 100 people", icon: "📱", label: "Phones", q: "Which country has more mobile phones per person?", get: (f) => f.ph, diff: 25,
      show: (v) => `${nf(v, 0)} phones per 100 people`, fact: (w, l, d, fw, fl) => `${w} has about ${nf(fw.ph, 0)} mobile subscriptions for every 100 people; ${l} has ${nf(fl.ph, 0)}.` },
    { id: "ap", grp: "travel", sub: "Number of airports and airfields", icon: "✈️", label: "Airports", q: "Which country has more airports?", get: (f) => f.ap, ratio: 1.5,
      show: (v) => `${nf(v)} ${v === 1 ? "airport" : "airports"}`, fact: (w, l, r, fw, fl) => `${w} has ${nf(fw.ap)} airports and airfields, ${l} has ${nf(fl.ap)}.` },
    { id: "rw", grp: "travel", sub: "Total length of railway track", icon: "🚆", label: "Railways", q: "Which country has more railway track?", get: (f) => f.rw, ratio: 1.5,
      show: (v) => `${bigNum(v)} km of track`, fact: (w, l, r) => `${poss(w)} railways are about ${times(r)} as long as ${poss(l)}.` },
    { id: "al", grp: "habits", sub: "Litres of pure alcohol per adult each year", icon: "🍷", label: "Drinking", q: "Where do people drink more alcohol?", get: (f) => f.al, diff: 2,
      show: (v) => (v === 0 ? "Almost none" : `${nf(v, 1)} litres a year`), fact: (w, l, d) => `Adults in ${w} drink about ${nf(d, 1)} litres more pure alcohol a year than in ${l}.` },
    { id: "sm", grp: "habits", sub: "Share of adults who use tobacco", icon: "🚬", label: "Smoking", q: "Where do more people smoke?", get: (f) => f.sm, diff: 6,
      show: (v) => `${nf(v, 0)}% use tobacco`, fact: (w, l, d, fw, fl) => `About ${nf(fw.sm, 0)}% of adults in ${w} use tobacco, against ${nf(fl.sm, 0)}% in ${l}.` },
    { id: "co2", grp: "nature", sub: "Tonnes of CO₂ per person each year", icon: "🏭", label: "Emissions", q: "Who emits more CO₂ per person?", get: (f) => (f.co2 && f.p ? (f.co2 * 1e6) / f.p : null), ratio: 1.4,
      show: (v) => `${v >= 10 ? nf(v, 0) : nf(v, 1)} t per person`, fact: (w, l, r) => `Each person in ${w} accounts for about ${times(r)} as much CO₂ as someone in ${l}.` },
  ];
  // Is this a fair question? Returns the winner's index (0 or 1) or -1.
  function judge(cat, fa, fb) {
    const a = cat.get(fa), b = cat.get(fb);
    if (a == null || b == null) return -1;
    const hi = Math.max(a, b), lo = Math.min(a, b);
    if (cat.diff != null) return hi - lo >= cat.diff ? (a > b ? 0 : 1) : -1;
    if (lo <= 0) return cat.zeroOk && hi > 0 ? (a > b ? 0 : 1) : -1;
    return hi / lo >= cat.ratio ? (a > b ? 0 : 1) : -1;
  }
  function makeRound() {
    const pool = features.filter((f) => f.properties.p && facts[f.id]).map((f) => f.id);
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const used = new Set(), qs = [], grpCount = {};
    // Pick the question types first: each at most once a round, never two of
    // a kind in a row (population then crowding), and no kind more than twice.
    const cats = CMP_CATS.slice().sort(() => Math.random() - 0.5);
    let last = null;
    while (qs.length < CMP_ROUND && cats.length) {
      const i = cats.findIndex((c) => c.grp !== last && (grpCount[c.grp] || 0) < 2);
      if (i < 0) break;
      const cat = cats.splice(i, 1)[0];
      // Then a fair pair of countries for it: often neighbours or the same continent.
      let pair = null;
      for (let tries = 0; !pair && tries < 400; tries++) {
        const a = pick(pool);
        if (used.has(a)) continue;
        const roll = Math.random(), cont = byId.get(a).properties.c;
        const cands = (roll < 0.4 ? facts[a].nb || [] : roll < 0.8 ? pool.filter((id) => byId.get(id).properties.c === cont) : pool)
          .filter((id) => id !== a && !used.has(id) && facts[id] && judge(cat, facts[a], facts[id]) >= 0);
        if (cands.length) pair = Math.random() < 0.5 ? [a, pick(cands)] : [pick(cands), a];
      }
      if (!pair) continue;
      qs.push({ cat, ids: pair, win: judge(cat, facts[pair[0]], facts[pair[1]]) });
      used.add(pair[0]); used.add(pair[1]);
      grpCount[cat.grp] = (grpCount[cat.grp] || 0) + 1;
      last = cat.grp;
    }
    return qs;
  }

  function openCompare() {
    show("compare");
    Promise.all([ready, factsReady()]).then(() => {
      $("cmp-loading").hidden = true;
      cmp = { qs: makeRound(), i: 0, right: 0, streak: 0, best: 0, picks: [], t0: performance.now() };
      $("cmp-end").hidden = true;
      renderCompare();
    });
  }
  $("compare-open").addEventListener("click", openCompare);
  $("cmp-again").addEventListener("click", openCompare);

  // Country outline that fills its box (sizes are not given away).
  function shapeSvg(svgEl, f, w, h, pad) {
    const main = mainPart(f);
    const proj = fitFlat(main, w, h, pad);
    const sel = d3.select(svgEl).attr("viewBox", `0 0 ${w} ${h}`);
    sel.selectAll("*").remove();
    sel.append("path").attr("class", "shape").attr("d", d3.geoPath(proj)(f));
    return proj.scale();
  }
  // A card map: the country with its neighbours faintly around it, a
  // graticule, and a small world locator in the corner.
  function cardMap(svgEl, f, w, h) {
    const main = mainPart(f);
    const proj = fitFlat(main, w, h, 32);
    const path = d3.geoPath(proj);
    const sel = d3.select(svgEl).attr("viewBox", `0 0 ${w} ${h}`);
    sel.selectAll("*").remove();
    const g = sel.append("g").attr("class", "mapg");
    g.append("path").attr("class", "grat").attr("d", path(d3.geoGraticule().step([5, 5])()));
    // Leave out far-off parts (Alaska, overseas islands) that would only peek in at the edge.
    let shape = f;
    if (f.geometry.type === "MultiPolygon") {
      const inView = f.geometry.coordinates.filter((c) => {
        const [[a0, b0], [a1, b1]] = path.bounds({ type: "Polygon", coordinates: c });
        return a0 >= -2 && b0 >= -2 && a1 <= w + 2 && b1 <= h + 2;
      });
      shape = { type: "Feature", geometry: { type: "MultiPolygon", coordinates: inView } };
    }
    g.append("path").attr("class", "shape").attr("d", path(shape));
    return proj.scale();
  }
  function renderCmpDots(el) {
    el.replaceChildren(...cmp.qs.map((q, n) => {
      const i = document.createElement("i");
      i.className = q.picked == null ? (n === cmp.i && el.id === "cmp-dots" ? "now" : "") : q.picked === q.win ? "ok" : "bad";
      return i;
    }));
  }
  function renderCompare() {
    const q = cmp.qs[cmp.i];
    q.picked = null;
    $("cmp-step").textContent = `Question ${cmp.i + 1} of ${cmp.qs.length}`;
    $("cmp-right").textContent = cmp.right;
    $("cmp-streak").textContent = cmp.streak;
    $("cmp-cat").textContent = `${q.cat.icon} ${q.cat.label}`;
    $("cmp-question").textContent = q.cat.q;
    $("cmp-sub").textContent = q.cat.sub;
    renderCmpDots($("cmp-dots"));
    $("cmp-result").classList.remove("show");
    q.scales = [];
    ["cmp-a", "cmp-b"].forEach((el, n) => {
      const card = $(el), f = byId.get(q.ids[n]);
      card.className = "cmp-card";
      card.disabled = false;
      card.innerHTML = '<span class="cmp-flagbg" aria-hidden="true"></span>' +
        '<svg class="cmp-shape" aria-hidden="true"></svg><span class="cmp-scale"></span>' +
        '<span class="cmp-name"></span><span class="cmp-chips"></span>' +
        '<span class="cmp-reveal"><span class="cmp-val"></span><span class="cmp-bar"><i></i></span></span>';
      card.querySelector(".cmp-flagbg").style.backgroundImage = `url(${flagSrc(f)})`;
      q.scales[n] = cardMap(card.querySelector("svg"), f, 360, 200);
      const img = new Image(); img.className = "flag"; img.alt = ""; img.src = flagSrc(f);
      const name = card.querySelector(".cmp-name");
      name.append(img, document.createTextNode(f.properties.n));
      const region = REGIONS.find((r) => r.id === f.properties.c);
      const ff = facts[f.id] || {};
      const chips = [];
      if (region) chips.push(["🌍", region.name]);
      if (ff.cap) chips.push(["🏛️", ff.cap[0]]);
      card.querySelector(".cmp-chips").replaceChildren(...chips.map(([i, t]) => {
        const c = document.createElement("span"); c.className = "chip"; c.textContent = `${i} ${t}`; return c;
      }));
      card.setAttribute("aria-label", f.properties.n);
    });
    $("cmp-a").focus({ preventScroll: true });
  }
  function pickCompare(side) {
    const q = cmp && cmp.qs[cmp.i];
    if (!q || q.picked != null) return;
    q.picked = side;
    const ok = side === q.win;
    if (ok) { cmp.right++; cmp.streak++; cmp.best = Math.max(cmp.best, cmp.streak); } else cmp.streak = 0;
    $("cmp-right").textContent = cmp.right;
    $("cmp-streak").textContent = cmp.streak;
    renderCmpDots($("cmp-dots"));
    const fs = q.ids.map((id) => facts[id]);
    const vals = fs.map((f) => q.cat.get(f));
    const max = Math.max(...vals.map(Math.abs)) || 1;
    ["cmp-a", "cmp-b"].forEach((el, n) => {
      const card = $(el);
      card.disabled = true;
      card.classList.add("revealed", n === q.win ? "win" : "lose");
      if (n === side) card.classList.add(ok ? "right" : "wrong");
      card.querySelector(".cmp-val").textContent = q.cat.show(vals[n], fs[n]);
      // Bars for amounts; for latitude and height differences a bar adds little.
      const bar = card.querySelector(".cmp-bar i");
      const share = q.cat.id === "cap" ? 0 : Math.max(0.02, Math.abs(vals[n]) / max);
      card.querySelector(".cmp-bar").hidden = q.cat.id === "cap";
      requestAnimationFrame(() => (bar.style.width = `${share * 100}%`));
    });
    // Size question: redraw both outlines at the same scale.
    if (q.cat.id === "area") {
      const s = Math.min(...q.scales);
      ["cmp-a", "cmp-b"].forEach((el, n) => {
        const k = s / q.scales[n];
        const path = $(el).querySelector(".mapg");
        if (k < 0.999) requestAnimationFrame(() => (path.style.transform = `scale(${k})`));
        $(el).querySelector(".cmp-scale").textContent = "Shown to scale";
      });
    }
    const w = q.win, l = 1 - w;
    const a = vals[w], b = vals[l];
    const amount = q.cat.diff != null ? Math.abs(a - b) : b > 0 ? a / b : 0;
    q.factText = capFirst(q.cat.fact(nameOf(q.ids[w]), nameOf(q.ids[l]), amount, fs[w], fs[l]));
    $("cmp-verdict").textContent = ok ? "Correct!" : `Not quite. It's ${nameOf(q.ids[w])}.`;
    $("cmp-verdict").className = "cmp-verdict " + (ok ? "ok" : "bad");
    $("cmp-fact").textContent = q.factText;
    $("cmp-next").textContent = cmp.i + 1 >= cmp.qs.length ? "See your score →" : "Next question →";
    $("cmp-result").classList.add("show");
    $("cmp-next").focus({ preventScroll: true });
  }
  $("cmp-a").addEventListener("click", () => pickCompare(0));
  $("cmp-b").addEventListener("click", () => pickCompare(1));
  $("cmp-next").addEventListener("click", () => {
    if (!cmp || cmp.qs[cmp.i].picked == null) return;
    cmp.i++;
    if (cmp.i >= cmp.qs.length) finishCompare(); else renderCompare();
  });
  document.addEventListener("keydown", (ev) => {
    if (!$("compare").classList.contains("active") || !cmp || !$("cmp-end").hidden) return;
    const q = cmp.qs[cmp.i];
    if (q.picked == null && (ev.key === "ArrowLeft" || ev.key === "1")) pickCompare(0);
    else if (q.picked == null && (ev.key === "ArrowRight" || ev.key === "2")) pickCompare(1);
  });
  function finishCompare() {
    const total = cmp.qs.length, score = cmp.right;
    const time = Math.round(performance.now() - cmp.t0);
    $("cmp-end-score").textContent = `${score} / ${total}`;
    const best = store.get(CMP_BEST);
    const better = !best || score > best.score || (score === best.score && time < best.time);
    if (better) store.set(CMP_BEST, { score, max: total, time });
    $("cmp-end-best").textContent = (better ? (best ? "New personal best! " : "") : `Your best: ${best.score}/${best.max}. `) +
      (cmp.best > 2 ? `Longest streak: ${cmp.best} in a row.` : "");
    renderCmpDots($("cmp-end-dots"));
    $("cmp-end-msg").textContent = score === total ? "Perfect round! You really know your world."
      : score >= 8 ? "Excellent. You know your countries."
      : score >= 5 ? "Nice work. Play again for a new set of matchups."
      : "Tricky ones! Every round brings new countries and questions.";
    $("cmp-end").hidden = false;
  }

  // Home card art: a different well-known pair on each visit.
  const CMP_ART = [["BRA", "ARG"], ["FRA", "ESP"], ["ITA", "GRC"], ["USA", "MEX"], ["EGY", "TUR"], ["DEU", "POL"], ["CAN", "AUS"], ["PER", "COL"]];
  ready.then(() => {
    const pair = CMP_ART[Math.floor(Math.random() * CMP_ART.length)];
    pair.forEach((id, n) => { if (byId.get(id)) shapeSvg($(n ? "cmp-art-b" : "cmp-art-a"), byId.get(id), 200, 160, 8); });
  });

  // ---------- Road Trip ----------
  // Get from one country to another over land borders. Name the countries in
  // between; each guess is coloured by how far it is off a shortest route.
  // The trip is done when the guessed countries link start and end.
  const TRIP_STATS = "worldfun.trip.stats";
  let trip = null, tripGraph = null, tripDims = { w: 0, h: 0 }, tripProj = null;
  function buildTripGraph() {
    const g = new Map();
    const add = (a, b) => { if (!g.has(a)) g.set(a, new Set()); g.get(a).add(b); };
    for (const [id, f] of Object.entries(facts)) {
      if (!byId.get(id)) continue;
      for (const n of f.nb || []) if (byId.get(n)) { add(id, n); add(n, id); }
    }
    return g;
  }
  // Land-border steps from one country to every other it can reach.
  function hops(from, allowed) {
    const d = new Map([[from, 0]]), q = [from];
    while (q.length) {
      const c = q.shift();
      for (const n of tripGraph.get(c) || []) {
        if (d.has(n) || (allowed && !allowed.has(n))) continue;
        d.set(n, d.get(c) + 1); q.push(n);
      }
    }
    return d;
  }
  function newTrip() {
    // Start and end are countries big enough to see on the map.
    const big = (id) => byId.get(id).properties.p && (facts[id].a || 0) >= 2000;
    const starts = [...tripGraph.keys()].filter(big);
    for (let tries = 0; tries < 500; tries++) {
      const from = starts[Math.floor(Math.random() * starts.length)];
      const dFrom = hops(from);
      // 2 to 5 countries in between; shorter trips come up more often.
      const want = [3, 3, 3, 4, 4, 4, 5, 5, 6][Math.floor(Math.random() * 9)];
      const ends = [...dFrom].filter(([id, d]) => d === want && big(id)).map(([id]) => id);
      if (!ends.length) continue;
      const to = ends[Math.floor(Math.random() * ends.length)];
      const dTo = hops(to);
      const D = dFrom.get(to), min = D - 1;
      return { from, to, dFrom, dTo, D, min, max: min + 4, guesses: [], hints: [], done: false, won: false };
    }
    return null;
  }
  // 1 = on a shortest route, 2 = one step out of the way, 3 = off course.
  function tripScore(id) {
    const a = trip.dFrom.get(id), b = trip.dTo.get(id);
    if (a == null || b == null) return 3;
    const extra = a + b - trip.D;
    return extra === 0 ? 1 : extra <= 1 ? 2 : 3;
  }
  // A shortest route through the guessed countries, if they link start and end.
  function linkedRoute(extra = []) {
    const allowed = new Set([trip.to, ...trip.guesses, ...extra]);
    const prev = new Map([[trip.from, null]]), q = [trip.from];
    while (q.length) {
      const c = q.shift();
      if (c === trip.to) break;
      for (const n of tripGraph.get(c) || []) if (allowed.has(n) && !prev.has(n)) { prev.set(n, c); q.push(n); }
    }
    if (!prev.has(trip.to)) return null;
    const path = [];
    for (let c = trip.to; c; c = prev.get(c)) path.unshift(c);
    return path;
  }
  // A shortest route that uses as many of the guesses as possible.
  function bestRoute() {
    const guessed = new Set(trip.guesses);
    const path = [trip.from];
    let c = trip.from;
    while (c !== trip.to) {
      const steps = [...tripGraph.get(c)].filter((n) => trip.dTo.get(n) === trip.dTo.get(c) - 1);
      c = steps.find((n) => guessed.has(n)) || steps[Math.floor(Math.random() * steps.length)];
      path.push(c);
    }
    return path;
  }

  // The main landmass of each country, as one shape to frame or centre on.
  const asGeom = (g) => (g.type === "Feature" ? g.geometry : g);
  const mainParts = (ids) => ({ type: "GeometryCollection", geometries: ids.map((id) => asGeom(mainPart(byId.get(id)))) });
  const tsvg = d3.select("#tmap");
  const tLayer = tsvg.append("g");
  const tzoom = d3.zoom().scaleExtent([0.4, 16]).clickDistance(6).on("zoom", (ev) => tLayer.attr("transform", ev.transform));
  tsvg.call(tzoom);
  $("t-zin").addEventListener("click", () => tsvg.transition().call(tzoom.scaleBy, 1.6));
  $("t-zout").addEventListener("click", () => tsvg.transition().call(tzoom.scaleBy, 1 / 1.6));
  $("t-zreset").addEventListener("click", () => tsvg.transition().call(tzoom.transform, d3.zoomIdentity));

  function drawTrip(refit) {
    const box = $("t-wrap").getBoundingClientRect();
    const w = box.width, h = box.height;
    if (refit || !tripProj || Math.abs(w - tripDims.w) > 2 || Math.abs(h - tripDims.h) > 2) {
      tripDims = { w, h };
      // Frame the start, the end and one shortest route, leaving room for the panel.
      // Countries in between count by their centre, so a huge one (Russia)
      // doesn't shrink the rest.
      const route = bestRoute(), frame = mainParts([trip.from, trip.to]);
      for (const id of route.slice(1, -1)) frame.geometries.push({ type: "Point", coordinates: d3.geoCentroid(mainPart(byId.get(id))) });
      const [lon, lat] = d3.geoCentroid(frame);
      const panel = Math.min(h * 0.45, ($("t-form").offsetHeight || 150) + 30);
      tripProj = d3.geoAzimuthalEqualArea().rotate([-lon, -lat]).clipAngle(90)
        .fitExtent([[40, 70], [Math.max(60, w - 40), Math.max(120, h - panel)]], frame);
      tsvg.call(tzoom.transform, d3.zoomIdentity);
    }
    tsvg.attr("viewBox", `0 0 ${w} ${h}`);
    const path = d3.geoPath(tripProj);
    tLayer.selectAll("*").remove();
    tLayer.append("path").attr("class", "graticule").attr("d", path(d3.geoGraticule10()));
    // All land as one quiet shape: no borders, so the map shows where land is
    // but not which countries are there.
    tLayer.append("g").selectAll("path").data(features).join("path").attr("class", "land").attr("d", path);
    const shown = [
      ...trip.hints.filter((id) => !trip.guesses.includes(id)).map((id) => [id, "hint"]),
      ...trip.guesses.map((id) => [id, "s" + tripScore(id)]),
      ...(trip.done && !trip.won ? trip.reveal.filter((id) => !trip.guesses.includes(id) && id !== trip.from && id !== trip.to).map((id) => [id, "missed"]) : []),
      [trip.from, "from"], [trip.to, "to"],
    ];
    tLayer.append("g").selectAll("path").data(shown).join("path")
      .attr("class", ([, k]) => "c " + k).attr("d", ([id]) => path(byId.get(id)));
    // Small countries also get a dot so they can be seen.
    tLayer.append("g").selectAll("circle").data(shown.filter(([id]) => {
      const [[x0, y0], [x1, y1]] = path.bounds(byId.get(id));
      return Math.max(x1 - x0, y1 - y0) < 10;
    })).join("circle").attr("class", ([, k]) => "dot " + k).attr("r", 6)
      .attr("cx", ([id]) => (tripProj(d3.geoCentroid(byId.get(id))) || [0, 0])[0])
      .attr("cy", ([id]) => (tripProj(d3.geoCentroid(byId.get(id))) || [0, 0])[1]);
    if (trip.done) {
      const route = trip.won ? linkedRoute() : trip.reveal;
      const pts = route.map((id) => tripProj(d3.geoCentroid(mainPart(byId.get(id))))).filter(Boolean);
      tLayer.append("path").attr("class", "t-line").attr("d", d3.line().curve(d3.curveCatmullRom)(pts));
      tLayer.append("g").selectAll("circle").data(pts).join("circle").attr("class", "t-pin").attr("r", 4)
        .attr("cx", (p) => p[0]).attr("cy", (p) => p[1]);
    }
  }

  const tripName = (id) => byId.get(id).properties.n;
  function flagLabel(id, cls) {
    const span = document.createElement("span");
    span.className = cls;
    const f = byId.get(id), img = new Image();
    img.className = "flag"; img.alt = ""; img.src = flagSrc(f);
    span.append(img, document.createTextNode(f.properties.n));
    return span;
  }
  function renderTrip(refit) {
    $("t-route").replaceChildren(flagLabel(trip.from, "t-from"), document.createTextNode(" → "), flagLabel(trip.to, "t-to"));
    const goal = $("t-goal");
    goal.replaceChildren(document.createTextNode("Travel from "), flagLabel(trip.from, "t-from"),
      document.createTextNode(" to "), flagLabel(trip.to, "t-to"),
      document.createTextNode(` over land. The shortest way crosses ${trip.min} ${trip.min === 1 ? "country" : "countries"}.`));
    $("t-guesses").replaceChildren(...trip.guesses.map((id) => {
      const c = document.createElement("span");
      c.className = "t-chip s" + tripScore(id);
      c.textContent = tripName(id);
      return c;
    }));
    $("t-used").textContent = trip.guesses.length;
    $("t-max").textContent = trip.max;
    const left = trip.max - trip.guesses.length;
    $("t-left").textContent = `${left} ${left === 1 ? "guess" : "guesses"} left`;
    $("t-hint").disabled = trip.done;
    $("t-skip").textContent = trip.guesses.length ? "Give up" : "New route";
    drawTrip(refit);
  }

  function openTrip() {
    show("trip");
    Promise.all([ready, aliasesReady, factsReady()]).then(([, aliases]) => {
      $("t-loading").hidden = true;
      if (!dailyIndex) dailyIndex = buildIndex(aliases);
      if (!tripGraph) tripGraph = buildTripGraph();
      trip = newTrip();
      $("t-end").hidden = true;
      $("t-form").hidden = false;
      $("t-input").value = "";
      renderTrip(true);
      if (matchMedia("(pointer: fine)").matches) $("t-input").focus({ preventScroll: true });
    });
  }
  $("trip-open").addEventListener("click", openTrip);
  $("t-again").addEventListener("click", openTrip);
  $("t-skip").addEventListener("click", () => {
    if (trip && trip.guesses.length && !trip.done) { finishTrip(false); return; }
    openTrip();
  });
  $("t-hint").addEventListener("click", () => {
    if (!trip || trip.done) return;
    // Outline (no name) of a country on a shortest route that is not found yet,
    // next to what is already linked to the start if possible.
    const route = bestRoute().slice(1, -1).filter((id) => !trip.guesses.includes(id) && !trip.hints.includes(id));
    if (!route.length) { toast("Every country you need is already on the map", "", null, $("t-toast")); return; }
    trip.hints.push(route[0]);
    toast("A country on the way is outlined in yellow", "", null, $("t-toast"));
    renderTrip(false);
  });

  function tripGuess(id) {
    if (!trip || trip.done) return;
    $("t-input").value = ""; tCloseSugg();
    const n = tripName(id);
    if (id === trip.from) { toast(`${n} is where you start`, "bad", null, $("t-toast")); return; }
    if (id === trip.to) { toast(`${n} is where you're going`, "bad", null, $("t-toast")); return; }
    if (trip.guesses.includes(id)) { toast(`You already went through ${n}`, "bad", null, $("t-toast")); return; }
    if (!tripGraph.get(id)) { toast(`${n} has no land borders. Try another country`, "bad", null, $("t-toast")); return; }
    trip.guesses.push(id);
    const s = tripScore(id);
    toast(s === 1 ? `${n}: on a shortest route` : s === 2 ? `${n}: a small detour` : `${n}: off course`, s === 1 ? "good" : "bad", byId.get(id), $("t-toast"));
    if (linkedRoute()) finishTrip(true);
    else if (trip.guesses.length >= trip.max) finishTrip(false);
    else renderTrip(false);
  }

  function finishTrip(won) {
    trip.done = true; trip.won = won;
    if (!won) trip.reveal = bestRoute();
    const st = store.get(TRIP_STATS) || { played: 0, won: 0, perfect: 0, streak: 0 };
    const perfect = won && trip.guesses.length === trip.min && !trip.hints.length;
    st.played++; if (won) st.won++; if (perfect) st.perfect++;
    st.streak = won ? st.streak + 1 : 0;
    store.set(TRIP_STATS, st);
    renderTrip(false);
    const g = trip.guesses.length;
    $("t-end-kicker").textContent = `Road Trip · ${tripName(trip.from)} → ${tripName(trip.to)}`;
    $("t-end-title").textContent = won ? (perfect ? "Perfect route!" : "You made it!") : "Out of fuel";
    $("t-end-emoji").textContent = trip.guesses.map((id) => ["", "🟩", "🟧", "🟥"][tripScore(id)]).join("") || "—";
    $("t-end-msg").textContent = won
      ? `${g} ${g === 1 ? "guess" : "guesses"}; the shortest way needs ${trip.min}.` + (trip.hints.length ? ` ${trip.hints.length} ${trip.hints.length === 1 ? "hint" : "hints"} used.` : "")
      : "Here is one of the shortest ways:";
    $("t-end-path").textContent = (won ? linkedRoute() : trip.reveal).map(tripName).join(" → ");
    setTimeout(() => { if (trip && trip.done) { $("t-end").hidden = false; $("t-form").hidden = true; } }, won ? 1100 : 700);
  }
  $("t-share").addEventListener("click", async () => {
    const text = `Terrarum Road Trip 🚗 ${tripName(trip.from)} → ${tripName(trip.to)}\n` +
      `${$("t-end-emoji").textContent} ${trip.won ? `${trip.guesses.length} guesses (shortest ${trip.min})` : "didn't make it"}\nhttps://www.playterrarum.com/road-trip/`;
    const done = (label) => { $("t-share").textContent = label; setTimeout(() => ($("t-share").textContent = "Share"), 2000); };
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text);
      done("Copied!");
    } catch (e) { if (!e || e.name !== "AbortError") done("Couldn't copy"); }
  });

  // Suggestions under the text box.
  let tSugg = [], tSuggAt = 0;
  function tCloseSugg() { tSugg = []; $("t-sugg").hidden = true; $("t-input").setAttribute("aria-expanded", "false"); }
  function tRenderSugg() {
    if (!tSugg.length) { tCloseSugg(); return; }
    $("t-sugg").replaceChildren(...tSugg.map((e, n) => {
      const li = document.createElement("li");
      li.setAttribute("role", "option");
      li.className = n === tSuggAt ? "on" : "";
      li.textContent = e.label;
      if (e.alias && e.rank >= 0.5) { const sm = document.createElement("small"); sm.textContent = e.alias; li.append(sm); }
      li.addEventListener("pointerdown", (ev) => { ev.preventDefault(); tripGuess(e.id); });
      return li;
    }));
    $("t-sugg").hidden = false;
    $("t-input").setAttribute("aria-expanded", "true");
  }
  $("t-input").addEventListener("input", () => { tSugg = suggest($("t-input").value); tSuggAt = 0; tRenderSugg(); });
  $("t-input").addEventListener("keydown", (ev) => {
    if (!tSugg.length) return;
    if (ev.key === "ArrowDown") { tSuggAt = (tSuggAt + 1) % tSugg.length; tRenderSugg(); ev.preventDefault(); }
    else if (ev.key === "ArrowUp") { tSuggAt = (tSuggAt - 1 + tSugg.length) % tSugg.length; tRenderSugg(); ev.preventDefault(); }
    else if (ev.key === "Escape") tCloseSugg();
  });
  $("t-input").addEventListener("blur", () => setTimeout(tCloseSugg, 100));
  $("t-form").addEventListener("submit", (ev) => {
    ev.preventDefault();
    if (!trip || trip.done) return;
    const text = $("t-input").value;
    if (tSugg.length) { tripGuess(tSugg[tSuggAt].id); return; }
    const ids = resolve(text), s = suggest(text);
    if (ids.length) { tripGuess(ids[0]); return; }
    if (s.length === 1) { tripGuess(s[0].id); return; }
    toast(text.trim() ? "Pick a country from the list" : "Type a country name", "bad", null, $("t-toast"));
  });
  new ResizeObserver(() => {
    if (!trip || !$("trip").classList.contains("active")) return;
    const box = $("t-wrap").getBoundingClientRect();
    if (Math.abs(box.width - tripDims.w) > 2 || Math.abs(box.height - tripDims.h) > 2) drawTrip(true);
  }).observe($("t-wrap"));

  // Home card art: a dotted road through a chain of countries.
  ready.then(() => {
    const ids = ["PRT", "ESP", "FRA", "DEU", "POL"], svg = d3.select("#trip-art");
    const fc = mainParts(ids);
    const proj = d3.geoAzimuthalEqualArea().rotate([-5, -46]).fitExtent([[10, 10], [590, 290]], fc);
    const path = d3.geoPath(proj);
    svg.attr("viewBox", "0 0 600 300");
    svg.selectAll("path.c").data(fc.geometries).join("path").attr("class", (d, i) => "c" + (i === 0 ? " from" : i === ids.length - 1 ? " to" : "")).attr("d", path);
    const pts = fc.geometries.map((g) => proj(d3.geoCentroid(g)));
    svg.append("path").attr("class", "road").attr("d", d3.line().curve(d3.curveCatmullRom)(pts));
    svg.append("g").selectAll("circle").data(pts).join("circle").attr("r", 6).attr("cx", (p) => p[0]).attr("cy", (p) => p[1]);
  });

  // Open the game that belongs to the address: /compare/ opens Compare, and so on.
  // Older links (/#daily, /#trip, /#compare, /#map, /#flags) still work and move to the new address.
  function route(path, how) {
    routing = how;
    try {
      if (path === "/daily-challenge/") openDaily();
      else if (path === "/compare/") openCompare();
      else if (path === "/road-trip/") openTrip();
      else if (path === "/country-guesser/" || path === "/flag-guesser/") {
        document.querySelector(`[data-mode="${path === "/flag-guesser/" ? "flags" : "map"}"]`).click();
      } else show("home");
    } finally { routing = "push"; }
  }
  const LEGACY = { "#daily": "/daily-challenge/", "#compare": "/compare/", "#trip": "/road-trip/", "#map": "/country-guesser/", "#flags": "/flag-guesser/" };
  const start = LEGACY[location.hash] || location.pathname;
  if (start !== "/") route(start, "replace");
  window.addEventListener("popstate", () => route(location.pathname, "none"));
}
