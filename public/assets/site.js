// austinkurpuis.com: the hero terrain, and rows that set in as they scroll
// into view. No dependencies.

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;

// ---- Terrain ------------------------------------------------------------
// A plane of dots seen in perspective, rolling slowly toward the viewer.
// The pointer raises a ridge under it, lit in the accent colour.

function terrain(canvas) {
  const ctx = canvas.getContext("2d");
  const COLS = 96, ROWS = 64;
  const SPAN = 9;            // world units across
  const NEAR = 1.2, FAR = 14;
  const CAM_H = 1.25;        // camera height above the plane
  const css = getComputedStyle(document.documentElement);
  const FG = css.getPropertyValue("--fg-rgb").split(",").map(Number);
  const ACCENT = css.getPropertyValue("--accent-rgb").split(",").map(Number);

  let w = 0, h = 0, dpr = 1, f = 1, horizon = 0;
  // the terrain thins out behind anything marked .hero__clear (the logo),
  // so the code in the A stays readable
  const clearEls = [...canvas.parentElement.querySelectorAll(".hero__clear")];
  let clear = [];
  const target = { x: 0, z: 6 };
  const lift = { x: 0, z: 6, s: 0 };
  let active = false, t = 0, last = 0, frame = 0, visible = true;

  function layout() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    f = Math.max(w, h * 1.4) * 0.62;
    horizon = h * 0.3;
    clear = clearEls.map((el) => {
      const b = el.getBoundingClientRect(), pad = 0;
      return [b.left - r.left - pad, b.top - r.top - pad, b.right - r.left + pad, b.bottom - r.top + pad];
    });
    draw();
  }

  function height(x, z) {
    const roll = z + t * 0.35;
    let y = Math.sin(x * 0.9 + roll * 0.7) * 0.11 +
      Math.sin(x * 0.35 - roll * 0.45 + 1.7) * 0.16 +
      Math.sin((x + roll) * 1.6) * 0.035;
    if (lift.s > 0.001) {
      const dx = x - lift.x, dz = (z - lift.z) * 0.8;
      y += Math.exp(-(dx * dx + dz * dz) * 0.6) * 0.65 * lift.s;
    }
    return y;
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    for (let j = 0; j < ROWS; j++) {
      const z = FAR - (j / (ROWS - 1)) * (FAR - NEAR);
      const depth = (z - NEAR) / (FAR - NEAR);          // 0 near, 1 far
      // dim at the horizon and again close to the camera, where the name sits
      const fade = Math.min(1, (1 - depth) * 3) * (0.35 + 0.65 * Math.min(1, depth * 2.2));
      for (let i = 0; i < COLS; i++) {
        const x = (i / (COLS - 1) - 0.5) * SPAN * (0.55 + depth * 1.6);
        const y = height(x, z);
        const sx = cx + (x / z) * f;
        const sy = horizon + ((CAM_H - y) / z) * f;
        if (sx < -4 || sx > w + 4 || sy > h + 4) continue;

        let glow = 0;
        if (lift.s > 0.001) {
          const dx = x - lift.x, dz = z - lift.z;
          glow = Math.exp(-(dx * dx + dz * dz) * 0.3) * lift.s;
        }
        const size = Math.max(0.9, 3 / Math.sqrt(z)) + glow * 1.6;
        let a = Math.min(1, (0.42 + y * 1.1) * fade + glow);
        for (const [x0, y0, x1, y1] of clear) {
          const ex = Math.max(x0 - sx, 0, sx - x1), ey = Math.max(y0 - sy, 0, sy - y1);
          const k = Math.min(1, Math.hypot(ex, ey) / 70);   // soft 70px edge
          a *= 0.1 + 0.9 * k * k;
        }
        if (a <= 0.01) continue;
        const k = Math.min(1, glow * 1.6);
        const r = FG[0] + (ACCENT[0] - FG[0]) * k, g = FG[1] + (ACCENT[1] - FG[1]) * k,
          b = FG[2] + (ACCENT[2] - FG[2]) * k;
        ctx.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${a})`;
        ctx.fillRect(sx - size / 2, sy - size / 2, size, size);
      }
    }
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    t += dt;
    lift.x += (target.x - lift.x) * 0.12;
    lift.z += (target.z - lift.z) * 0.12;
    lift.s += ((active ? 1 : 0) - lift.s) * 0.06;
    draw();
    frame = visible ? requestAnimationFrame(tick) : 0;
  }

  new ResizeObserver(layout).observe(canvas);
  if (reduceMotion) return;

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !frame) { last = 0; frame = requestAnimationFrame(tick); }
  }).observe(canvas);

  if (!finePointer) return;
  const hero = canvas.parentElement;
  hero.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    const sx = e.clientX - r.left, sy = e.clientY - r.top;
    // back-project onto the plane
    const below = sy - horizon;
    if (below < 8) { active = false; return; }
    const z = Math.min(FAR, (CAM_H * f) / below);
    target.x = ((sx - w / 2) * z) / f;
    target.z = z;
    active = true;
  });
  hero.addEventListener("pointerleave", () => { active = false; });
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
