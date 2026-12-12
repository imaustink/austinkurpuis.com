// austinkurpuis.com: the hero terrain, and rows that set in as they scroll
// into view. No dependencies.

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---- Terrain ------------------------------------------------------------
// A plane of dots seen in perspective, rolling slowly toward the viewer.
// The dots sit on a fixed world grid, and each row is as wide as the camera
// can see at its depth, so the plane has no edges at any screen size.

function terrain(canvas) {
  const ctx = canvas.getContext("2d");
  const ROWS = 64;
  const STEP = 0.1;         // world units between dots along a row
  const NEAR = 1.2, FAR = 14;
  const CAM_H = 1.25;        // camera height above the plane
  const FG = getComputedStyle(document.documentElement)
    .getPropertyValue("--fg-rgb").split(",").map(Number);

  let w = 0, h = 0, dpr = 1, f = 1, horizon = 0;
  let t = 0, last = 0, frame = 0, visible = true;

  function layout() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = `rgb(${FG})`;
    f = Math.max(w, h * 1.4) * 0.62;
    horizon = w < 832 ? h - 150 : h * 0.62;   // phones: a strip of ground under the content
    draw();
  }

  function height(x, z) {
    const roll = z + t * 0.35;
    return Math.sin(x * 0.9 + roll * 0.7) * 0.11 +
      Math.sin(x * 0.35 - roll * 0.45 + 1.7) * 0.16 +
      Math.sin((x + roll) * 1.6) * 0.035;
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    for (let j = 0; j < ROWS; j++) {
      const z = FAR - (j / (ROWS - 1)) * (FAR - NEAR);
      const depth = (z - NEAR) / (FAR - NEAR);          // 0 near, 1 far
      // dim at the horizon and again close to the camera
      const fade = Math.min(1, (1 - depth) * 3) * (0.35 + 0.65 * Math.min(1, depth * 2.2));
      const size = Math.max(0.9, 3 / Math.sqrt(z));
      // the half-width of the plane the camera sees at this depth, plus a margin
      const reach = ((cx + 24) * z) / f;
      const first = Math.ceil(-reach / STEP), lastCol = Math.floor(reach / STEP);
      for (let i = first; i <= lastCol; i++) {
        const x = i * STEP;
        const y = height(x, z);
        const sy = horizon + ((CAM_H - y) / z) * f;
        if (sy > h + 4) continue;
        const a = Math.min(1, (0.55 + y * 1.2) * fade);
        if (a <= 0.01) continue;
        ctx.globalAlpha = a;
        ctx.fillRect(cx + (x / z) * f - size / 2, sy - size / 2, size, size);
      }
    }
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    t += dt;
    draw();
    frame = visible ? requestAnimationFrame(tick) : 0;
  }

  new ResizeObserver(layout).observe(canvas);
  if (reduceMotion) return;

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !frame) { last = 0; frame = requestAnimationFrame(tick); }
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
