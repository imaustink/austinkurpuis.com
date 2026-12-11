// austinkurpuis.com: the hero's dot field and the talk previews. No dependencies.

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;

// ---- Dot field ----------------------------------------------------------
// A still grid of dots. Under the pointer they bend away like a lens and
// brighten; the few closest take the accent. Nothing moves on its own.

function dotField(canvas) {
  const ctx = canvas.getContext("2d");
  const GAP = 22;          // px between dots
  const RADIUS = 190;      // px of the lens
  const PUSH = 16;         // px the centre dots are pushed out
  const FG = [236, 235, 231];
  const ACCENT = [255, 91, 31];

  let w = 0, h = 0, dpr = 1, dots = [];
  const target = { x: -1e4, y: -1e4 };
  const lens = { x: -1e4, y: -1e4, s: 0 };   // s: strength, eased in and out
  let active = false, frame = 0;

  function layout() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    dots = [];
    const ox = (w % GAP) / 2, oy = (h % GAP) / 2;
    for (let y = oy; y <= h; y += GAP) {
      // fade toward the bottom, where the text sits
      const fade = 1 - Math.min(1, y / h) * 0.72;
      for (let x = ox; x <= w; x += GAP) dots.push(x, y, fade);
    }
    draw();
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    const R2 = RADIUS * RADIUS;
    for (let i = 0; i < dots.length; i += 3) {
      let x = dots[i], y = dots[i + 1];
      const fade = dots[i + 2];
      let alpha = 0.2 * fade, size = 1.25, color = FG;
      const dx = x - lens.x, dy = y - lens.y, d2 = dx * dx + dy * dy;
      if (lens.s > 0 && d2 < R2) {
        const d = Math.sqrt(d2) || 1;
        const f = (1 - d / RADIUS) ** 2 * lens.s;
        x += (dx / d) * PUSH * f;
        y += (dy / d) * PUSH * f;
        alpha += f * 0.8;
        size += f * 1.1;
        if (f > 0.55) color = ACCENT;
      }
      ctx.fillStyle = `rgba(${color[0]},${color[1]},${color[2]},${Math.min(alpha, 1)})`;
      ctx.fillRect(x - size / 2, y - size / 2, size, size);
    }
  }

  function tick() {
    lens.x += (target.x - lens.x) * 0.16;
    lens.y += (target.y - lens.y) * 0.16;
    lens.s += ((active ? 1 : 0) - lens.s) * 0.1;
    draw();
    const settled = Math.abs(target.x - lens.x) < 0.3 && Math.abs(target.y - lens.y) < 0.3 &&
      Math.abs((active ? 1 : 0) - lens.s) < 0.01;
    frame = settled ? 0 : requestAnimationFrame(tick);
  }
  const wake = () => { if (!frame) frame = requestAnimationFrame(tick); };

  new ResizeObserver(layout).observe(canvas);

  if (reduceMotion || !finePointer) return;

  const hero = canvas.parentElement;
  hero.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    target.x = e.clientX - r.left;
    target.y = e.clientY - r.top;
    if (!active) { active = true; if (lens.s < 0.01) { lens.x = target.x; lens.y = target.y; } }
    wake();
  });
  hero.addEventListener("pointerleave", () => { active = false; wake(); });
}

// ---- Talk previews --------------------------------------------------------
// Rows with data-preview show their thumbnail above the pointer.

function previews(img) {
  const rows = document.querySelectorAll(".row[data-preview]");
  if (!rows.length || !finePointer) return;

  for (const row of rows) new Image().src = row.dataset.preview;

  const pos = { x: 0, y: 0 }, cur = { x: 0, y: 0 };
  let frame = 0, shown = false;

  function place() {
    const k = reduceMotion ? 1 : 0.2;
    cur.x += (pos.x - cur.x) * k;
    cur.y += (pos.y - cur.y) * k;
    // above and right of the pointer, so the row being read stays uncovered
    img.style.transform = `translate3d(${cur.x + 20}px, ${cur.y - img.offsetHeight - 28}px, 0)`;
    const settled = Math.abs(pos.x - cur.x) < 0.3 && Math.abs(pos.y - cur.y) < 0.3;
    frame = shown && !settled ? requestAnimationFrame(place) : 0;
  }

  for (const row of rows) {
    row.addEventListener("pointerenter", (e) => {
      img.src = row.dataset.preview;
      if (!shown) { cur.x = pos.x = e.clientX; cur.y = pos.y = e.clientY; }
      shown = true;
      img.classList.add("is-on");
      if (!frame) frame = requestAnimationFrame(place);
    });
    row.addEventListener("pointermove", (e) => {
      pos.x = e.clientX; pos.y = e.clientY;
      if (!frame) frame = requestAnimationFrame(place);
    });
    row.addEventListener("pointerleave", () => {
      shown = false;
      img.classList.remove("is-on");
    });
  }
}

const field = document.querySelector(".hero__field");
if (field) dotField(field);
const preview = document.querySelector(".preview");
if (preview) previews(preview);
