// austinkurpuis.com: the hero terrain, and rows that set in as they scroll
// into view. No dependencies.

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---- Terrain ------------------------------------------------------------
// The ground is the Moon: local relief from NASA's LOLA elevation map, a
// stretch of the equator east of Tranquility Base (scripts/moon.py builds
// /assets/moon.bin). Each dot on screen is one cell of a search space, and a
// simulated quantum computer looks for the lowest one with Dürr–Høyer
// minimum finding: keep a threshold (drawn as a water level), run Grover's
// algorithm with the oracle "lower than the threshold" for a random number
// of rounds (the BBHT schedule, since how many cells are lower is unknown),
// measure, and lower the water whenever the result is lower. The run is
// planned up front from the exact probabilities, then played back: dots under
// the water are blue, brighter the more likely they are to be measured.
// When the minimum is found it glows, a wave crosses the plane, and it stops.

const MOON = { url: "/assets/moon.bin", rows: 128, cols: 160 };

async function terrain(canvas) {
  const ctx = canvas.getContext("2d");
  const STEP = 0.1;           // world units between dots across a row (one data column)
  const ROW_STEP = 0.114;     // world units between rows (one data row)
  const NEAR = 1.2, FAR = 14;
  const CAM_H = 1.25;         // camera height above the plane
  const AMP = 0.5;            // height of the relief, world units
  // pacing: every step takes at most a second
  const ITER = 0.2, BATCH = 1, DROP = 1, MISS = 0.6, DRAIN = 0.8, SETTLE = 3;
  const TAU_WET = 0.3, TAU_GLOW = 0.25;   // seconds for a dot's colour to settle
  // colours come from the stylesheet. Safari can run this before the
  // stylesheet applies, when the variables read as empty (and every dot would
  // be drawn black), so read them at layout time and fall back to the palette.
  const rgb = (name, fallback) => {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).split(",").map(Number);
    return v.length === 3 && v.every(Number.isFinite) ? v : fallback;
  };
  let FG = [230, 237, 243], ACCENT = [88, 183, 255], FG_CSS = `rgb(${FG})`;
  const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

  let grid;
  try {
    const res = await fetch(MOON.url);
    if (!res.ok) return;
    grid = Float32Array.from(new Uint8Array(await res.arrayBuffer()), (b) => b / 127.5 - 1);
  } catch { return; }

  // the latitude band is mirrored sideways, so the plane never ends
  function height(r, i) {
    let c = i + MOON.cols / 2;
    const period = 2 * MOON.cols;
    c = ((c % period) + period) % period;
    if (c >= MOON.cols) c = period - 1 - c;
    return grid[r * MOON.cols + c];
  }

  const R0 = Math.ceil(NEAR / ROW_STEP), R1 = Math.min(MOON.rows - 1, Math.floor(FAR / ROW_STEP));
  let w = 0, h = 0, f = 1, horizon = 0, stride = 1, dot = 1, iMax = 0;
  let N = 0, cellR, cellI, idxOf, idxReach = 0, vals, shownWet, shownGlow;
  let events, ripples, drains, done = 0, T = 0, snap = true;
  let last = 0, frame = 0, visible = true, replan = 0;

  function layout() {
    FG = rgb("--fg-rgb", FG); ACCENT = rgb("--accent-rgb", ACCENT); FG_CSS = `rgb(${FG})`;
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const changed = Math.round(r.width) !== Math.round(w) || Math.round(r.height) !== Math.round(h);
    w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    f = Math.max(w, h * 1.4) * 0.62;
    horizon = w < 832 ? h - 150 : h * 0.62;   // phones: a strip of ground under the content
    stride = Math.min(w, h) < 600 ? 2 : 1;      // small screens: every other row and column
    dot = stride > 1 ? 0.75 : 1;
    iMax = Math.ceil(((w / 2 + 24) * FAR) / f / STEP) + 1;
    return changed;
  }

  // ---- the search space: every dot this screen shows
  function space() {
    const rs = [], is = [], cx = w / 2, width = 2 * iMax + 1;
    idxReach = iMax;
    idxOf = new Int32Array((R1 + 1) * width).fill(-1);
    for (let r = R1; r >= R0; r--) {
      if (r % stride) continue;
      const z = r * ROW_STEP, reach = Math.floor(((cx + 24) * z) / f / STEP);
      for (let i = -reach; i <= reach; i++) {
        if (i % stride) continue;
        if (horizon + ((CAM_H - height(r, i) * AMP) / z) * f > h + 4) continue;
        idxOf[r * width + i + iMax] = rs.length;
        rs.push(r); is.push(i);
      }
    }
    cellR = Int32Array.from(rs); cellI = Int32Array.from(is);
    N = rs.length;
    vals = Float32Array.from(rs, (r, k) => height(r, is[k]));
    shownWet = new Float32Array(N);
    shownGlow = new Float32Array(N);
    snap = true;
  }

  // ---- Dürr–Høyer with the BBHT schedule, planned as a timeline of events
  function plan() {
    space();
    events = []; ripples = []; drains = [];
    if (!N) { done = 0; return; }
    let t = 0, oracle = 0, top = -Infinity;
    for (const v of vals) top = Math.max(top, v);
    // step 0: measuring the even superposition picks the first threshold at random
    let y = Math.floor(Math.random() * N);
    events.push({ t, kind: "start", y, top });
    t += 1;
    events.push({ t, kind: "pick", y });
    ripples.push({ t, x: y, amp: 1 });
    drains.push({ t: t + 0.1, from: top + 0.05, to: vals[y] });
    t += DROP;
    let m = 1;
    while (oracle < 22.5 * Math.sqrt(N) + 1.4 * Math.log2(N) ** 2) {
      let M = 0;
      for (const v of vals) if (v < vals[y]) M++;
      if (M === 0) break;                                     // y is a minimum
      const k = Math.floor(Math.random() * m);
      const theta = Math.asin(Math.sqrt(M / N));
      const dur = Math.min(Math.max(1, k) * ITER, BATCH);
      const a = Math.sin((2 * k + 1) * theta) ** 2;           // chance the measurement lands lower
      events.push({ t, kind: "grover", y, k, M, theta, dur });
      t += dur; oracle += k;
      const lower = Math.random() < a;
      let x = 0, n = Math.floor(Math.random() * (lower ? M : N - M));
      for (let i = 0; i < N; i++) if ((vals[i] < vals[y]) === lower && n-- === 0) { x = i; break; }
      events.push({ t, kind: "measure", y, x, M, a, lower });
      if (lower) {
        ripples.push({ t, x, amp: 1 });
        drains.push({ t: t + 0.1, from: vals[y], to: vals[x] });
        y = x; m = 1; t += DROP;
      } else {
        m = Math.min(1.2 * m, Math.sqrt(N)); t += MISS;
      }
    }
    events.push({ t, kind: "found", y });
    ripples.push({ t, x: y, amp: 0.8 });
    ripples.push({ t: t + 0.15, x: y, amp: 1, wide: true });
    done = t + SETTLE;
  }

  // what the timeline says at time T
  function state() {
    let e = events[0], level = events[0].top + 0.05, y = e.y;
    for (const ev of events) {
      if (ev.t > T) break;
      e = ev;
      y = ev.kind === "measure" && ev.lower && T - ev.t > 0.1 ? ev.x : ev.y;
    }
    for (const d of drains) if (d.t <= T) level = d.from + (d.to - d.from) * ease((T - d.t) / DRAIN);
    // a lake cell's probability, placed between 1/N (even spread) and 1/M (all in the lake)
    let a = 1, M = 0;
    if (e.kind === "grover") {
      const s = Math.min(e.k, ((T - e.t) / e.dur) * e.k);
      a = Math.sin((2 * s + 1) * e.theta) ** 2; M = e.M;
    } else if (e.kind === "measure") { a = e.a; M = e.M; }
    const glow = M ? Math.max(0, Math.min(1, (a * N - M) / (N - M))) : 1;
    return { level, y, glow, found: e.kind === "found" ? e : null };
  }

  function draw(dt) {
    ctx.clearRect(0, 0, w, h);
    if (!N) return;
    const kWet = snap ? 1 : 1 - Math.exp(-dt / TAU_WET);
    const kGlow = snap ? 1 : 1 - Math.exp(-dt / TAU_GLOW);
    snap = false;
    const S = state();
    const foundK = S.found ? ease((T - S.found.t) / 0.8) : 0;
    const live = ripples.filter((p) => T >= p.t && T - p.t < (p.wide ? 2.6 : 2))
      .map((p) => ({ age: T - p.t, amp: p.amp, wide: p.wide, r: cellR[p.x], i: cellI[p.x] }));
    const cx = w / 2, width = 2 * idxReach + 1;
    let beacon = null;

    for (let r = R1; r >= R0; r--) {
      if (r % stride) continue;
      const z = r * ROW_STEP;
      const depth = (z - NEAR) / (FAR - NEAR);              // 0 near, 1 far
      // dim at the horizon and again close to the camera
      const fade = Math.min(1, (1 - depth) * 3) * (0.35 + 0.65 * Math.min(1, depth * 2.2));
      const size = Math.max(0.9, 3 / Math.sqrt(z)) * dot;
      // the half-width of the plane the camera sees at this depth, plus a margin
      const reach = Math.floor(((cx + 24) * z) / f / STEP);
      for (let i = -reach; i <= reach; i++) {
        if (i % stride) continue;
        const v = height(r, i);
        let ripple = 0;
        for (const p of live) {
          const d = Math.hypot((r - p.r) * ROW_STEP, (i - p.i) * STEP);
          if (p.wide) {
            // one smooth crest that crosses the whole plane in under two seconds
            const dd = d - p.age * 7;
            if (dd > -1.2 && dd < 1.2)
              ripple += p.amp * 0.07 * Math.exp(-((dd / 0.4) ** 2)) * Math.exp(-d / 16) * (1 - ease((p.age - 1.8) / 0.8));
            continue;
          }
          const front = p.age * 0.7;
          if (d > front) continue;
          ripple += p.amp * 0.13 * Math.sin((d - front) * 9) *
            Math.exp(-p.age / 0.55) * Math.exp(-d / 0.65) * ease((front - d) / 0.2);
        }
        const sy = horizon + ((CAM_H - v * AMP - ripple) / z) * f;
        if (sy > h + 4) continue;
        const sx = cx + ((i * STEP) / z) * f;
        const k = (v + 1) / 2;
        let a = Math.min(1, (0.18 + 0.82 * k * k) * fade * 1.25);
        let s = size * (0.7 + 0.7 * k), col = null;
        const lift = Math.min(1, Math.abs(ripple) * 10);

        const idx = i < -idxReach || i > idxReach ? -1 : idxOf[r * width + i + idxReach];
        if (idx >= 0) {
          // under the water means strictly lower than the threshold (the oracle's
          // test), plus the cell that sets it; cells that only tie with it stay dry
          shownWet[idx] += ((vals[idx] < S.level || idx === S.y ? 1 : 0) - shownWet[idx]) * kWet;
          shownGlow[idx] += (S.glow - shownGlow[idx]) * kGlow;
          const wet = shownWet[idx];
          if (wet > 0.002) {
            const g = shownGlow[idx];
            col = FG.map((c, j) => Math.round(c + (ACCENT[j] - c) * wet));
            a += (Math.min(1, (0.78 + 0.22 * g) * Math.max(fade, 0.85)) - a) * wet;
            s += (Math.max(1.6 * dot, size * (1.6 + 0.6 * g)) - s) * wet;
          }
          if (foundK > 0 && idx === S.found.y) { beacon = [sx, sy, size]; s *= 1 + foundK; a = Math.max(a, foundK); }
        }
        if (foundK > 0 && !(idx >= 0 && idx === S.found.y)) a *= 1 - 0.3 * foundK;
        a = Math.min(1, a + lift * 0.6 * Math.max(fade, 0.4));
        s *= 1 + lift * 0.5;
        if (a <= 0.01) continue;
        ctx.globalAlpha = a;
        ctx.fillStyle = col ? `rgb(${col})` : FG_CSS;
        ctx.beginPath();
        ctx.arc(sx, sy, s * 0.565, 0, 6.2832);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    if (beacon) {
      // a soft glow on the minimum, added as light
      const [bx, by, bs] = beacon;
      const R = Math.max(22 * dot, bs * 11);
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, R);
      g.addColorStop(0, `rgba(${ACCENT},${0.4 * foundK})`);
      g.addColorStop(0.35, `rgba(${ACCENT},${0.14 * foundK})`);
      g.addColorStop(1, `rgba(${ACCENT},0)`);
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = g;
      ctx.fillRect(bx - R, by - R, R * 2, R * 2);
      ctx.globalCompositeOperation = "source-over";
    }
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    T += dt;
    draw(dt);
    // found and settled: stop for good
    frame = visible && T < done ? requestAnimationFrame(tick) : 0;
  }

  function run() {
    if (!frame && visible && T < done) { last = 0; frame = requestAnimationFrame(tick); }
  }

  function begin() {
    plan();
    T = reduceMotion ? done : 0;   // reduced motion: show the finished search, still
    snap = true;
    draw(0);
    if (!reduceMotion) run();
  }

  layout();
  begin();

  // a new size is a new search space, so a new search
  new ResizeObserver(() => {
    if (!layout()) { draw(0); return; }
    snap = true; draw(0);
    clearTimeout(replan);
    replan = setTimeout(begin, 400);
  }).observe(canvas);

  if (reduceMotion) return;
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    run();
  }).observe(canvas);
}

// ---- Reveal -------------------------------------------------------------
// Rows and section titles slide up once, the first time they're seen.

function reveal() {
  const items = document.querySelectorAll(".section h2, .index > li, .contact__mail");
  if (reduceMotion || !("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add("in");
      io.unobserve(e.target);
    }
  }, { rootMargin: "0px 0px -8% 0px" });
  items.forEach((el) => {
    // stagger siblings in the same list
    const i = [...el.parentElement.children].indexOf(el);
    el.style.setProperty("--i", Math.min(i, 8));
    el.classList.add("reveal");
    io.observe(el);
  });
}

const field = document.querySelector(".hero__field");
if (field) terrain(field);
reveal();
