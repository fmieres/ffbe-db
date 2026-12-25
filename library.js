/* Library: the game's Unit Encyclopedia. Without ?id= a tile per unit; with it that unit's poses, story and lines.
   The pose art is made by tools/build_library.py. Without it the page still works and shows the still sprite. */
const LIB = "library/";
const POSES = [["idle", "Idle"], ["standby", "Prepare"], ["atk", "Attack"], ["magic_standby", "Chant"], ["magic_atk", "Magic"],
  ["limit_atk", "Limit burst"], ["brave_shift", "Brave Shift"], ["win", "Victory"], ["dying", "Critical"], ["dead", "Defeat"],
  ["dance", "Dance"], ["magic_sealed_sword", "Sealed Sword"]];
const LINES = [["summon", "Summoned"], ["fuse", "Enhanced"], ["awaken", "Awakened"], ["trust", "Trust"]];
const TICK = 1000 / 60;

/* ---- every unit ---- */
async function browse() {
  const page = document.getElementById("page");
  const units = (await getJSON("data/library.json")).map(u => ({ ...u, hay: fold(`${u.name} ${u.series}`) }));
  const count = new Map();
  units.forEach(u => u.series && count.set(u.series, (count.get(u.series) || 0) + 1));
  page.innerHTML = `<h1>Library</h1>
    <p class="muted">Like the game's Unit Encyclopedia: pick a unit to see its poses, its story and what it says.</p>
    <div class="filters panel"><div class="filter-row">
      <input id="q" type="text" placeholder="Unit name" aria-label="Unit name" style="flex:1 1 200px; min-width:0">
      <select id="series" aria-label="Series" style="max-width:100%; min-width:0"><option value="">Every series</option>${[...count].sort((a, b) => b[1] - a[1])
        .map(([s, n]) => `<option value="${esc(s)}">${esc(s)} (${n})</option>`).join("")}</select>
    </div></div>
    <p class="summary" id="summary"></p><div class="libgrid" id="results"></div>`;
  const q = document.getElementById("q"), series = document.getElementById("series");
  q.value = pageState.get("q") || "";
  series.value = pageState.get("series") || "";
  const render = () => {
    const words = queryWords(q.value);
    const out = units.filter(u => (!series.value || u.series === series.value) && words.every(w => u.hay.includes(w)));
    document.getElementById("summary").textContent = `${out.length} units`;
    document.getElementById("results").innerHTML = out.map(u => `<a class="libtile" href="library.html?id=${u.id}">
      <img loading="lazy" src="sprites/thumb/${spriteId(u.id)}.webp" alt="" onerror="this.remove()"><span>${highlight(u.name, words)}</span></a>`).join("");
    pageState.save({ q: q.value, series: series.value });
  };
  q.addEventListener("input", render);
  series.addEventListener("change", render);
  render();
  keepScroll();
}

/* ---- poses ---- */
async function loadPoses(id) {
  const index = await getJSON(LIB + "index.json");
  if (!index[id]) return null;
  const res = await fetch(`${LIB}${index[id]}.bin`);
  if (!res.ok) return null;
  const set = JSON.parse(await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).text());
  const sheet = new Image();
  sheet.src = `${LIB}${set.s}.webp`;
  await sheet.decode();
  return { ...set, sheet };
}

const steps = flat => Array.from({ length: flat.length / 4 }, (_, i) => flat.slice(i * 4, i * 4 + 4));

/* the space a pose needs around the unit's own point, in the game's pixels */
function boundsOf(frames, seq) {
  const b = { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity };
  for (const [f, ox, oy] of seq) {
    const p = frames[f];
    for (let i = 0; i < p.length; i += 10) {
      const w = p[i + 8], h = p[i + 9], cx = p[i] + ox + w / 2, cy = p[i + 1] + oy + h / 2;
      const a = p[i + 5] * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
      const hw = (w * c + h * s) / 2, hh = (w * s + h * c) / 2;
      b.l = Math.min(b.l, cx - hw); b.r = Math.max(b.r, cx + hw); b.t = Math.min(b.t, cy - hh); b.b = Math.max(b.b, cy + hh);
    }
  }
  return b.l < b.r ? b : { l: -50, t: -50, r: 50, b: 50 };
}

function player(canvas, set) {
  const ctx = canvas.getContext("2d"), PAD = 12;
  let intro = [], loop = [], box, start = 0, paused = null, last = -1;
  const total = seq => seq.reduce((n, s) => n + Math.max(1, s[3]), 0);
  const at = (seq, t) => { for (const s of seq) { t -= Math.max(1, s[3]); if (t < 0) return s; } return seq[seq.length - 1]; };
  const paint = step => {
    const w = canvas.width, h = canvas.height, bw = box.r - box.l, bh = box.b - box.t;
    const fit = Math.min((w - PAD * 2) / bw, (h - PAD * 2) / bh), scale = Math.min(fit, 2 * devicePixelRatio);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#10172a";                                           // glows are added to what is behind them, so it can't be see-through
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = scale % 1 !== 0;
    const x0 = w / 2 - (box.l + box.r) / 2 * scale, y0 = h / 2 - (box.t + box.b) / 2 * scale;
    const [f, ox, oy] = step, p = set.f[f];
    for (let i = p.length - 10; i >= 0; i -= 10) {                       // the first part is drawn on top
      const [x, y, flip, blend, opacity, rot, sx, sy, pw, ph] = p.slice(i, i + 10);
      ctx.setTransform(scale, 0, 0, scale, x0 + (x + ox + pw / 2) * scale, y0 + (y + oy + ph / 2) * scale);
      if (rot) ctx.rotate(-rot * Math.PI / 180);
      if (flip) ctx.scale(flip & 1 ? -1 : 1, flip & 2 ? -1 : 1);
      ctx.globalAlpha = Math.min(1, opacity / 100);
      ctx.globalCompositeOperation = blend === 1 ? "lighter" : "source-over";
      ctx.drawImage(set.sheet, sx, sy, pw, ph, -pw / 2, -ph / 2, pw, ph);
    }
  };
  const tick = now => {
    if (!canvas.isConnected) return;
    if (paused === null) {
      const t = Math.max(0, now - start) / TICK, first = total(intro);
      const step = t < first ? at(intro, t) : at(loop, (t - first) % total(loop));
      if (step !== last) paint(last = step);
    }
    requestAnimationFrame(tick);
  };
  const size = () => {
    canvas.width = Math.round(canvas.clientWidth * devicePixelRatio);
    canvas.height = Math.round(canvas.clientHeight * devicePixelRatio);
    if (last !== -1) paint(last);
  };
  new ResizeObserver(size).observe(canvas);
  size();
  return {
    play(pose) {
      intro = pose === "win" && set.p.win_before ? steps(set.p.win_before) : [];
      loop = steps(set.p[pose]);
      box = boundsOf(set.f, [...intro, ...loop]);
      start = performance.now();
      paused = null;
      paint(last = (intro[0] || loop[0]));
    },
    pause() {                                                            // true when it is now paused
      if (paused === null) { paused = performance.now(); return true; }
      start += performance.now() - paused;
      paused = null;
      return false;
    },
    start() { requestAnimationFrame(tick); },
  };
}

/* ---- one unit ---- */
const says = t => esc(t).replace(/&lt;br&gt;/g, " ");

async function showUnit(id) {
  const page = document.getElementById("page");
  let u;
  try { u = await getJSON(`data/unit/${id}.bin`); }
  catch { page.innerHTML = `<p>Unit ${esc(id)} not found. <a href="library.html">All units</a></p>`; return; }
  document.title = `${u.name} · Library · FFBE JP Offline DB`;
  let pose = pageState.get("pose") || "idle";
  const formLinks = () => u.forms.map(f =>
    `<a class="${f.id === u.id ? "on" : ""}" href="library.html?id=${f.id}${pose === "idle" ? "" : `&pose=${esc(pose)}`}">${esc(f.label)}</a>`).join("");
  const lines = LINES.filter(([k]) => u.lines?.[k]);
  page.innerHTML = `<p class="muted"><a href="library.html">← Library</a></p>
    <h1>${esc(u.name)} <span class="muted" style="font-size:16px">${esc(u.form)}</span></h1>
    <div class="forms" id="libforms">${formLinks()}</div>
    <div class="libstage"><img class="sprite" src="sprites/${spriteId(u.id)}.webp" alt="${esc(u.name)}"></div>
    <div class="chips libposes" id="poses" role="group" aria-label="Pose"></div>
    ${u.lore ? `<h2>Story</h2><div class="panel libstory">${says(u.lore)}</div>` : ""}
    ${lines.length ? `<h2>Lines</h2><div class="panel liblines">${lines.map(([k, l]) =>
      `<div><span class="label">${l}</span><q>${says(u.lines[k])}</q></div>`).join("")}</div>` : ""}
    <p><a href="unit.html?id=${esc(u.id)}">Stats, limit burst and skills →</a></p>`;

  const set = await loadPoses(u.id).catch(() => null);
  const box = document.getElementById("poses");
  if (!set) { box.innerHTML = `<span class="muted">The poses couldn't be loaded.</span>`; return; }
  const have = POSES.filter(([k]) => set.p[k] && steps(set.p[k]).some(([f]) => set.f[f].length));   // a few are blank in the game
  if (!have.some(([k]) => k === pose)) pose = "idle";
  const stage = page.querySelector(".libstage"), canvas = document.createElement("canvas");
  canvas.setAttribute("role", "img");
  stage.replaceChildren(canvas);
  const show = player(canvas, set);
  const buttons = () => {
    box.innerHTML = have.map(([k, l]) => `<button class="chip${k === pose ? " on" : ""}" data-pose="${k}" aria-pressed="${k === pose}">${l}</button>`).join("")
      + `<button class="chip" id="pause">Pause</button>`;
    canvas.setAttribute("aria-label", `${u.name}: ${have.find(([k]) => k === pose)[1]}`);
    document.getElementById("libforms").innerHTML = formLinks();
  };
  buttons();
  show.play(pose);
  show.start();
  box.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.id === "pause") { b.textContent = show.pause() ? "Play" : "Pause"; return; }
    pose = b.dataset.pose;
    buttons();
    show.play(pose);
    history.replaceState(null, "", `library.html?id=${encodeURIComponent(u.id)}${pose === "idle" ? "" : `&pose=${pose}`}`);
  });
}

if (pageState.get("id")) showUnit(pageState.get("id")); else browse();
