{
  // ---------- Regions ----------
  // Continent views use an equal-area projection centred on the continent and
  // fitted to a lon/lat box, so shapes stay true and neighbours show for context.
  const REGIONS = [
    { id: "world", name: "Whole world", world: true },
    { id: "africa", name: "Africa", center: [17, 2], lon: [-20, 52], lat: [-35, 37] },
    { id: "asia", name: "Asia", center: [88, 30], lon: [26, 146], lat: [-10, 55] },
    { id: "europe", name: "Europe", center: [14, 52], lon: [-24, 42], lat: [34, 70] },
    { id: "north-america", name: "North America", center: [-98, 42], lon: [-168, -55], lat: [8, 72] },
    { id: "south-america", name: "South America", center: [-60, -21], lon: [-82, -34], lat: [-55, 12] },
    { id: "oceania", name: "Oceania", center: [158, -18], lon: [112, 192], lat: [-47, 10] },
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
    return d3.geoAzimuthalEqualArea()
      .rotate([-region.center[0], -region.center[1]])
      .clipAngle(100)
      .fitExtent([[pad, pad], [w - pad, h - pad]], { type: "MultiPoint", coordinates: pts });
  }

  const inRegion = (f, region) => f.properties.p === 1 && (region.world || f.properties.c === region.id);

  // ---------- Helpers ----------
  const $ = (id) => document.getElementById(id);
  const fmt = (ms, tenths) => {
    const s = ms / 1000, m = Math.floor(s / 60), r = s - m * 60;
    return `${m}:${(tenths ? r.toFixed(1) : Math.floor(r).toString()).padStart(tenths ? 4 : 2, "0")}`;
  };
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

  let toastTimer;
  function toast(text, kind = "") {
    const t = $("toast");
    t.textContent = text;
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

  // ---------- Region picker ----------
  function renderRegions() {
    const list = $("region-list");
    if (list.childElementCount) { updateBests(); return; }
    ready.then(() => {
      for (const region of REGIONS) {
        const n = features.filter((f) => inRegion(f, region)).length;
        const btn = document.createElement("button");
        btn.className = "region" + (region.world ? " world" : "");
        const W = region.world ? 900 : 300, H = region.world ? 180 : 120;
        const path = d3.geoPath(makeProjection(region, W, H, 6));
        const svg = d3.select(btn).append("svg").attr("viewBox", `0 0 ${W} ${H}`)
          .attr("preserveAspectRatio", "xMidYMid meet").attr("aria-hidden", "true");
        svg.selectAll("path").data(features).join("path")
          .attr("d", path).attr("class", (f) => (inRegion(f, region) ? "on" : ""));
        const nm = document.createElement("span"); nm.className = "rn"; nm.textContent = region.name;
        const ct = document.createElement("span"); ct.className = "rc"; ct.textContent = `${n} countries`;
        const best = document.createElement("span"); best.className = "rb"; best.dataset.region = region.id;
        btn.append(nm, ct, best);
        btn.addEventListener("click", () => startRegion(region.id));
        list.append(btn);
      }
      updateBests();
    });
  }
  function updateBests() {
    document.querySelectorAll(".rb").forEach((el) => {
      const b = store.get("worldfun.best." + el.dataset.region);
      el.textContent = b ? `Best: ${b.score}/${b.max} pts in ${fmt(b.time)}` : "";
    });
  }

  // ---------- Game ----------
  const svg = d3.select("#map");
  const zoomLayer = svg.append("g");
  let game = null;
  let zoom, currentK = 1, dims = { w: 0, h: 0 };

  function startRegion(id) {
    show("game");
    ready.then(() => {
      const region = regionById[id];
      const ids = features.filter((f) => inRegion(f, region)).map((f) => f.id);
      game = {
        region, order: shuffle(ids.slice()), total: ids.length, idx: 0, attempts: 0,
        results: new Map(), started: false, t0: 0, elapsed: 0, timer: null, locked: false,
      };
      $("start-title").textContent = region.name;
      $("start-desc").textContent = `${ids.length} countries. Take a look around, then press Start to begin the clock.`;
      $("start-overlay").hidden = false;
      $("end-overlay").hidden = true;
      $("skip").hidden = true;
      $("prompt-label").textContent = "";
      $("prompt-name").textContent = region.name;
      drawMap();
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

  // Apply colours from game state to every shape.
  function restyle() {
    zoomLayer.selectAll(".c.play, .dot").each(function () {
      const id = this.dataset.id;
      const r = game.results.get(id);
      this.classList.toggle("done", !!r);
      this.classList.toggle("idle", !game.started);
      this.classList.remove("s1", "s2", "s3");
      if (r) this.classList.add("s" + Math.min(r, 3));
    });
  }

  function shapes(id) { return zoomLayer.selectAll(`[data-id="${CSS.escape(id)}"]`); }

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
      toast(r === 1 ? `${f.properties.n}. First try!` : `${f.properties.n}. Got it`, "good");
      restyle();
      next();
      return;
    }
    game.attempts++;
    const wrong = shapes(id).classed("wrong", true);
    setTimeout(() => wrong.classed("wrong", false), 700);
    if (game.attempts >= 3) {
      miss(`Nope, that's ${f.properties.n}. The answer was ${byId.get(target).properties.n}`);
    } else {
      toast(`Nope, that's ${f.properties.n}. ${3 - game.attempts} ${3 - game.attempts === 1 ? "try" : "tries"} left`, "bad");
      updateHud();
    }
  }

  // Out of tries (or skipped): mark red, point at the answer, then move on.
  function miss(message) {
    const target = game.order[game.idx];
    game.results.set(target, 4);
    game.locked = true;
    restyle();
    toast(message, "bad");
    const s = shapes(target).classed("reveal", true);
    const [[x0, y0], [x1, y1]] = game.path.bounds(byId.get(target));
    const r = Math.max(14, Math.hypot(x1 - x0, y1 - y0) / 2 + 10);
    const ring = zoomLayer.select(".rings").append("circle").attr("class", "ring")
      .attr("cx", (x0 + x1) / 2).attr("cy", (y0 + y1) / 2).attr("data-r", r);
    sizeDots();
    updateHud();
    setTimeout(() => {
      s.classed("reveal", false);
      ring.remove();
      if (!game) return;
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
      $("prompt-label").textContent = "Find";
      $("prompt-name").textContent = byId.get(game.order[game.idx]).properties.n;
      $("tries").innerHTML = [0, 1, 2].map((i) => `<i class="${i < game.attempts ? "used" : ""}"></i>`).join("");
    } else {
      $("tries").innerHTML = "";
    }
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
    $("prompt-label").textContent = "";
    $("prompt-name").textContent = "All done!";
    const { g, y, r } = updateHud();
    const vals = [...game.results.values()];
    const score = vals.reduce((s, v) => s + (v === 1 ? 3 : v === 2 ? 2 : v === 3 ? 1 : 0), 0);
    const max = game.total * 3;
    $("end-time").textContent = fmt(game.elapsed, true);
    $("e-g").textContent = g; $("e-y").textContent = y; $("e-r").textContent = r;
    $("end-score").textContent = `Score: ${score} of ${max} points (3 for first try, 2 for second, 1 for third).`;
    const key = "worldfun.best." + game.region.id;
    const best = store.get(key);
    const better = !best || score > best.score || (score === best.score && game.elapsed < best.time);
    if (better) store.set(key, { score, max, time: Math.round(game.elapsed) });
    $("end-best").textContent = better
      ? (best ? "New personal best!" : "Your first run here. That's the score to beat.")
      : `Personal best: ${best.score} points in ${fmt(best.time)}`;
    setTimeout(() => { if (game) $("end-overlay").hidden = false; }, 600);
  }

  function stopGame() {
    if (game) clearInterval(game.timer);
    game = null;
    $("timer").textContent = "0:00";
  }

  $("quit").addEventListener("click", () => show("regions"));
  $("again").addEventListener("click", () => startRegion(game.region.id));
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
      if (Math.abs(box.width - dims.w) > 2 || Math.abs(box.height - dims.h) > 2) drawMap();
    }, 150);
  }).observe($("mapwrap"));
}
