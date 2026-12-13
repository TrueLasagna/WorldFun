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
    window.scrollTo(0, 0);
  }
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
  const flagSrc = (f) => (f && f.properties.f ? `flags/${f.properties.f}.svg` : "");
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
  function toast(text, kind = "", f = null) {
    const t = $("toast");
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
  const ready = fetch("data/world.json")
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
  const globeReady = fetch("data/globe.json").then((r) => r.json()).then((topo) => {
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
  makeGlobe($("hero-globe"));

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
}
