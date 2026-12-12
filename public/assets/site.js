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
// The camera circles the field the whole time. When the minimum is found it
// glows, a wave crosses the plane, and the circle's centre glides to it.

const MOON = { url: "/assets/moon.bin", rows: 128, cols: 160 };

async function terrain(canvas) {
  const ctx = canvas.getContext("2d");
  const STEP = 0.1;           // world units between dots across a row (one data column)
  const ROW_STEP = 0.114;     // world units between rows (one data row)
  const NEAR = 1.2, FAR = 14;
  const CAM_H = 1.25;         // camera height above the plane
  const AMP = 0.5;            // height of the relief, world units
  // pacing: every step takes at most a second
  // a miss is quick (MISS_BATCH of amplification, then MISS); a hit takes its time
  const ITER = 0.2, BATCH = 1, MISS_BATCH = 0.4, DROP = 1, MISS = 0.2, DRAIN = 0.8;
  // the camera circles the search field from the start, one lap every 100 s;
  // once the minimum is found, the circle's centre moves to it
  const PAN_AT = 1.2, RAMP = 4, ORBIT = (2 * Math.PI) / 100;
  const panTime = (d) => Math.min(9, Math.max(4.5, 3 + d * 1.2));   // seconds; longer for longer moves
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
  // smootherstep: speed and acceleration both start and end at zero
  const glide = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));

  let grid;
  try {
    const res = await fetch(MOON.url);
    if (!res.ok) return;
    grid = Float32Array.from(new Uint8Array(await res.arrayBuffer()), (b) => b / 127.5 - 1);
  } catch { return; }

  // the patch is mirrored in both directions, so the plane never ends,
  // whichever way the camera turns
  const mirror = (n, size) => {
    const period = 2 * size;
    n = ((n % period) + period) % period;
    return n >= size ? period - 1 - n : n;
  };
  // each load searches a different spot: a random point of the patch, kept
  // clear of its edges so the field never straddles a mirror line
  const spotR = 38 + Math.floor(Math.random() * (MOON.rows - 76));
  const spotI = 42 + Math.floor(Math.random() * (MOON.cols - 84));
  let offR = 0, offI = 0;   // set in space(): moves the spot under the field's centre
  const height = (r, i) => grid[mirror(r + offR, MOON.rows) * MOON.cols + mirror(i + offI, MOON.cols)];

  let w = 0, h = 0, f = 1, horizon = 0, stride = 1, dot = 1;
  let dist = 6, field = 4;   // camera's distance from the centre it circles; the search field's radius
  let N = 0, cellR, cellI, idxOf, idxRow0 = 0, idxRows = 0, idxReach = 0, vals, shownWet, shownGlow;
  let events, ripples, drains, T = 0, snap = true;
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
    // place the circle: its centre about half-way down the band of ground, and
    // the field around it small enough to stay on screen from every side
    const half = (w / 2 + 24) / f;
    const nearest = (CAM_H * f) / (h - horizon) * 1.05;   // closest depth whose ground is on screen
    dist = Math.max(Math.min(11, (CAM_H * f) / (0.5 * (h - horizon))), nearest + 4);
    field = Math.max(1, Math.min(4.5, dist - nearest, 1.1 * half * dist, FAR - 0.5 - dist));
    return changed;
  }

  // ---- the camera: a point on the plane (x across, z away) and a heading
  // the camera circles a centre at distance `dist`, starting from the origin
  // looking straight ahead; the centre moves to the minimum once it's found
  function camera() {
    const fin = events && events.length ? events[events.length - 1] : null;
    let cx = 0, cz = dist;
    if (fin && fin.kind === "found") {
      const tx = cellI[fin.y] * STEP, tz = cellR[fin.y] * ROW_STEP;
      const u = glide((T - fin.t - PAN_AT) / panTime(Math.hypot(tx - cx, tz - cz)));
      cx += (tx - cx) * u;
      cz += (tz - cz) * u;
    }
    const yaw = ORBIT * (T < RAMP ? (T * T) / (2 * RAMP) : T - RAMP / 2);   // eases in
    return { x: cx - dist * Math.sin(yaw), z: cz - dist * Math.cos(yaw), yaw };
  }

  // call fn(r, i, xc, zc) for every grid dot the camera sees, xc and zc in camera space
  function visit(cam, fn) {
    const sn = Math.sin(cam.yaw), cs = Math.cos(cam.yaw);
    const half = (w / 2 + 24) / f;             // half the view's width, per unit of depth
    // the view's footprint on the plane, as a box of rows and columns
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const zc of [NEAR, FAR]) for (const xc of [-half * zc, half * zc]) {
      const x = cam.x + xc * cs + zc * sn, z = cam.z - xc * sn + zc * cs;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    }
    x0 = Math.min(x0, cam.x); x1 = Math.max(x1, cam.x); z0 = Math.min(z0, cam.z); z1 = Math.max(z1, cam.z);
    for (let r = Math.floor(z1 / ROW_STEP); r >= Math.ceil(z0 / ROW_STEP); r--) {
      if (stride > 1 && r & 1) continue;
      const dz = r * ROW_STEP - cam.z;
      for (let i = Math.ceil(x0 / STEP); i <= Math.floor(x1 / STEP); i++) {
        if (stride > 1 && i & 1) continue;
        const dx = i * STEP - cam.x;
        const zc = dx * sn + dz * cs;
        if (zc < NEAR || zc > FAR) continue;
        const xc = dx * cs - dz * sn;
        if (Math.abs(xc) > half * zc) continue;
        fn(r, i, xc, zc);
      }
    }
  }

  // ---- the search space: every dot within `field` of the circle's centre
  function space() {
    const rs = [], is = [];
    offR = spotR - Math.round(dist / ROW_STEP);
    offI = spotI;
    idxRow0 = Math.floor((dist - field) / ROW_STEP);
    idxRows = Math.ceil((dist + field) / ROW_STEP) - idxRow0 + 1;
    idxReach = Math.ceil(field / STEP);
    const width = 2 * idxReach + 1;
    idxOf = new Int32Array(idxRows * width).fill(-1);
    for (let r = idxRow0; r < idxRow0 + idxRows; r++) {
      if (stride > 1 && r & 1) continue;
      for (let i = -idxReach; i <= idxReach; i++) {
        if (stride > 1 && i & 1) continue;
        if (Math.hypot(i * STEP, r * ROW_STEP - dist) > field) continue;
        idxOf[(r - idxRow0) * width + i + idxReach] = rs.length;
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
    if (!N) return;
    let t = 0, oracle = 0, top = -Infinity;
    for (const v of vals) top = Math.max(top, v);
    // step 0: measuring the even superposition picks the first threshold at random
    let y = Math.floor(Math.random() * N);
    events.push({ t, kind: "start", y, top });
    t += 1;
    events.push({ t, kind: "pick", y });
    ripples.push({ t, x: y, amp: 1 });
    ripples.push({ t: t + 0.15, x: y, amp: 0.75, wide: true });
    drains.push({ t: t + 0.1, from: top + 0.05, to: vals[y] });
    t += DROP;
    let m = 1;
    while (oracle < 22.5 * Math.sqrt(N) + 1.4 * Math.log2(N) ** 2) {
      let M = 0;
      for (const v of vals) if (v < vals[y]) M++;
      if (M === 0) break;                                     // y is a minimum
      const k = Math.floor(Math.random() * m);
      const theta = Math.asin(Math.sqrt(M / N));
      const a = Math.sin((2 * k + 1) * theta) ** 2;           // chance the measurement lands lower
      const lower = Math.random() < a;
      const dur = Math.min(Math.max(1, k) * ITER, lower ? BATCH : MISS_BATCH);
      events.push({ t, kind: "grover", y, k, M, theta, dur });
      t += dur; oracle += k;
      let x = 0, n = Math.floor(Math.random() * (lower ? M : N - M));
      for (let i = 0; i < N; i++) if ((vals[i] < vals[y]) === lower && n-- === 0) { x = i; break; }
      events.push({ t, kind: "measure", y, x, M, a, lower });
      if (lower) {
        ripples.push({ t, x, amp: 1 });
        ripples.push({ t: t + 0.15, x, amp: 0.75, wide: true });   // every hit sends a wave across the plane
        drains.push({ t: t + 0.1, from: vals[y], to: vals[x] });
        y = x; m = 1; t += DROP;
      } else {
        m = Math.min(1.2 * m, Math.sqrt(N)); t += MISS;
      }
    }
    events.push({ t, kind: "found", y });
    ripples.push({ t, x: y, amp: 0.8 });
    ripples.push({ t: t + 0.15, x: y, amp: 1, wide: true });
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

    visit(camera(), (r, i, xc, z) => {
      const depth = (z - NEAR) / (FAR - NEAR);              // 0 near, 1 far
      // dim at the horizon and again close to the camera
      const fade = Math.min(1, (1 - depth) * 3) * (0.35 + 0.65 * Math.min(1, depth * 2.2));
      const size = Math.max(0.9, 3 / Math.sqrt(z)) * dot;
      const v = height(r, i);
      let ripple = 0, isMin = false;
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
      if (sy > h + 4) return;
      const sx = cx + (xc / z) * f;
      const k = (v + 1) / 2;
      let a = Math.min(1, (0.18 + 0.82 * k * k) * fade * 1.25);
      let s = size * (0.7 + 0.7 * k), col = null;
      const lift = Math.min(1, Math.abs(ripple) * 10);

      const ri = r - idxRow0;
      const idx = ri < 0 || ri >= idxRows || i < -idxReach || i > idxReach ? -1 : idxOf[ri * width + i + idxReach];
      if (idx >= 0) {
        // under the water means strictly lower than the threshold (the oracle's
        // test), plus the cell that sets it; cells that only tie with it stay dry
        shownWet[idx] += ((vals[idx] < S.level || idx === S.y ? 1 : 0) - shownWet[idx]) * kWet;
        shownGlow[idx] += (S.glow - shownGlow[idx]) * kGlow;
        const wet = shownWet[idx];
        if (wet > 0.002) {
          const g = shownGlow[idx];
          col = FG.map((c, j) => Math.round(c + (ACCENT[j] - c) * wet));
          // capped so the lake doesn't shout: 0.55 opacity at the lower bound, 0.7 at the upper
          a += ((0.55 + 0.15 * g) * Math.max(fade, 0.85) - a) * wet;
          s += (Math.max(1.5 * dot, size * (1.4 + 0.35 * g)) - s) * wet;
        }
        isMin = foundK > 0 && idx === S.found.y;
      }
      if (foundK > 0 && !(idx >= 0 && idx === S.found.y)) a *= 1 - 0.3 * foundK;   // the minimum stays as it was
      a = Math.min(1, a + lift * 0.6 * Math.max(fade, 0.4));
      s *= 1 + lift * 0.5;
      if (isMin) { beacon = [sx, sy, s]; return; }   // drawn last, on top
      if (a <= 0.01) return;
      ctx.globalAlpha = a;
      ctx.fillStyle = col ? `rgb(${col})` : FG_CSS;
      ctx.beginPath();
      ctx.arc(sx, sy, s * 0.565, 0, 6.2832);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    if (beacon) {
      // the minimum: a dark dot, a little larger than the rest, with a light blue border
      const [bx, by, bs] = beacon;
      const lw = Math.max(1, 1.2 * dot);
      const r = Math.max(bs * 0.565, (bs * 0.565 + 2 * dot) * foundK);
      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgb(13,17,23)";
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, 6.2832);
      ctx.fill();
      ctx.globalAlpha = 0.95 * foundK;
      ctx.strokeStyle = "rgb(143,203,255)";
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(bx, by, r + lw / 2, 0, 6.2832);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    T += dt;
    draw(dt);
    frame = visible ? requestAnimationFrame(tick) : 0;
  }

  function run() {
    if (!frame && visible && N) { last = 0; frame = requestAnimationFrame(tick); }
  }

  function begin() {
    plan();
    // reduced motion: show the finished search, centred, still
    T = reduceMotion && N ? events[events.length - 1].t + PAN_AT + panTime(Infinity) : 0;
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
