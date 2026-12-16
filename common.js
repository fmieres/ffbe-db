const ELEMENTS = ["Fire", "Ice", "Lightning", "Water", "Wind", "Earth", "Light", "Dark"];
const STATS = ["ATK", "DEF", "MAG", "SPR"];

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
/* the game's own icon for a skill or limit burst (site/icons/skill/<icon id>.png, made by tools/icons.py) */
const skillIcon = (icon, cls = "") => icon && icon !== "0"
  ? `<img class="sicon ${cls}" src="icons/skill/${esc(icon)}.png" alt="" loading="lazy" onerror="this.remove()">` : "";
/* A skill's effects; abilities an effect activates or unlocks are written out under it (tools/effects_view.py) */
const effectsHTML = list => list.map(e => `<div>${e.target ? `<span class="tgt">${esc(e.target)}</span>` : ""}${esc(e.text)}${multiHTML(e.multi)}${castsHTML(e)}</div>`).join("");
/* Multi-cast rule in words (tools/effects_view.py "multi") */
const uniqueNames = list => [...new Set(list.map(x => x.name))];
const multiHTML = m => {
  if (!m) return "";
  const cats = m.cats.map(c => c === "Ability" ? "abilities" : `${c.toLowerCase()} magic`);
  const can = [cats.length ? `the unit's own ${cats.join(", ").replace(/, ([^,]*)$/, " and $1")}` : "", uniqueNames(m.plus).map(esc).join(", ")].filter(Boolean).join(", plus ");
  return `<div class="muted">Can use: ${can}${m.minus.length ? `. Except: ${uniqueNames(m.minus).map(esc).join(", ")}` : ""}</div>`;
};
const castsHTML = e => (e.casts || []).map(c =>
    `<div class="cast"><b class="withicon">${skillIcon(c.icon, "small")}<span>${esc(c.name)}</span></b>${effectsHTML(c.effects)}</div>`).join("") +
  (e.list?.length ? `<div class="muted">Abilities: ${e.list.map(l => esc(l.name)).join(", ")}</div>` : "");
/* The game's short description. Some say "(One use every 5 turns) Refer to long description for full details":
   vague = the effects have to be read for what it does, text = what is left without that sentence */
const LONG_DESC = /refer to long description[^\n]*/i;
const description = s => ({ vague: !s.description || LONG_DESC.test(s.description), text: (s.description || "").replace(LONG_DESC, "").trim() });
const turnsText = t => t == null ? "" : t === "KO" ? "until KO" : `${t}T`;

/* ---- page state in the URL, so Back (and a copied link) brings the same filters and scroll back ----
   pageState.get(k) / .list(k) read the URL; pageState.save({k: v}) writes it with replaceState (no new history step).
   Values: Set or array -> "a,b", true -> "1", "" / false / empty -> left out. */
if ("scrollRestoration" in history) history.scrollRestoration = "manual";     // we restore it ourselves once the list is drawn
const pageState = {
  params: new URLSearchParams(location.search),
  get(k) { return this.params.get(k); },
  list(k) { const v = this.params.get(k); return v ? v.split(",") : []; },
  save(values) {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(values)) {
      const s = v instanceof Set || Array.isArray(v) ? [...v].join(",") : v === true ? "1" : v === false || v == null ? "" : String(v);
      if (s) p.set(k, s);
    }
    const url = location.pathname + (p.toString() ? `?${p}` : "") + location.hash;
    if (url !== location.pathname + location.search + location.hash) history.replaceState(history.state, "", url);
  },
};

/* Form controls whose URL key is their id: restore them from the URL (before wiring them up), and read them back for save().
   A control at its default (the value written in the HTML) is left out of the URL. */
function restoreControls(ids) {
  for (const id of ids) {
    const el = document.getElementById(id), v = pageState.get(id);
    if (!el || v == null) continue;
    if (el.type === "checkbox") el.checked = v === "1"; else el.value = v;
  }
}
function controlState(ids) {
  const out = {};
  for (const id of ids) {
    const el = document.getElementById(id);
    if (!el) continue;
    if (el.type === "checkbox") { if (el.checked !== el.defaultChecked) out[id] = el.checked ? "1" : "0"; }
    else {
      const def = el.tagName === "SELECT" ? ([...el.options].find(o => o.defaultSelected) || el.options[0])?.value : el.defaultValue;
      if (el.value !== def) out[id] = el.value.trim();
    }
  }
  return out;
}

/* A row of toggle chips bound to a Set (multi-select); chips already in the Set start on. */
function chipGroup(el, values, set, cls, onChange) {
  el.innerHTML = values.map(v => `<button class="chip ${cls}${set.has(v) ? " on" : ""}" data-v="${esc(v)}">${esc(v)}</button>`).join(" ");
  el.addEventListener("click", e => {
    const b = e.target.closest(".chip");
    if (!b) return;
    set.has(b.dataset.v) ? set.delete(b.dataset.v) : set.add(b.dataset.v);
    b.classList.toggle("on");
    onChange();
  });
}

/* Call once the page's content is drawn: go back to where the reader was, and remember the place when they leave.
   Images that load late can move the page, so the place is re-applied as they load until the reader scrolls. */
function keepScroll() {
  const save = () => history.replaceState({ ...history.state, scrollY }, "");
  addEventListener("pagehide", save);
  document.addEventListener("click", e => { if (e.target.closest("a[href]")) save(); }, true);
  const y = history.state?.scrollY;
  if (!y) return;
  let moved = false;
  const stop = () => { moved = true; };
  for (const ev of ["wheel", "touchstart", "keydown"]) addEventListener(ev, stop, { once: true, passive: true });
  const go = () => { if (!moved) scrollTo(0, y); };
  go();
  requestAnimationFrame(go);
  document.addEventListener("load", e => { if (e.target.tagName === "IMG") go(); }, true);
  setTimeout(stop, 3000);
}

async function getJSON(path) {
  const r = await fetch(path, { cache: "no-cache" });   // revalidate: data files change on rebuilds
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
}

/* Group a list of debuffs into readable tags: same kind + value + turns share one tag. */
function debuffTags(debuffs) {
  const groups = new Map();
  for (const d of debuffs) {
    const key = `${d.kind}|${d.value}|${d.turns}`;
    if (!groups.has(key)) groups.set(key, { ...d, whats: [] });
    const g = groups.get(key);
    if (!g.whats.includes(d.what)) g.whats.push(d.what);
  }
  return [...groups.values()].map(g => {
    let what = g.whats.join("/");
    if (g.kind === "Imperil" && g.whats.length === 8) what = "All elements";
    if (g.kind === "Break" && g.whats.length === 4) what = "All stats";
    const val = g.value != null ? ` ${g.kind === "Ailment" ? "" : "−"}${g.value}%` : "";
    const label = g.kind === "Break" || g.kind === "Imperil" ? `${g.kind} ${what}` : what;
    return `<span class="tag ${esc(g.kind.split(" ")[0])}">${esc(label)}${esc(val)}${g.turns != null ? `<em>${esc(turnsText(g.turns))}</em>` : ""}</span>`;
  }).join("");
}

/* Unit search in the top bar: every word of the query must appear somewhere (any order, partial words ok). */
const fold = s => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const queryWords = q => fold(q).split(/\s+/).filter(Boolean);
const matchWords = (words, text) => { const t = fold(text); return words.every(w => t.includes(w)); };

let _units;
const allUnits = () => _units ??= getJSON("data/units.json").then(us => us.map(u => ({
  ...u, hay: fold(`${u.name} ${u.form} ${u.id}`), lname: fold(u.name),
})));

function highlight(text, words) {
  const ft = fold(text);
  const mark = new Array(text.length).fill(false);
  for (const w of words) {                                          // folding keeps lengths for Latin names
    let i = ft.indexOf(w);
    while (i >= 0) { for (let k = i; k < i + w.length; k++) mark[k] = true; i = ft.indexOf(w, i + 1); }
  }
  let out = "", open = false;
  [...text].forEach((c, i) => {
    if (mark[i] !== open) { out += open ? "</b>" : "<b>"; open = mark[i]; }
    out += esc(c);
  });
  return out + (open ? "</b>" : "");
}

/* Search box that filters a page's own list (same matching as the top bar, no dropdown).
   pageSearch("q", "elsewhere", render) wires the input; in render use
   search.matches(...texts) to filter, search.mark(text) to highlight, and
   search.showElsewhere(shownUnitIds, "label") to link matching units that the list doesn't show. */
function pageSearch(inputId, elsewhereId, onChange) {
  const input = document.getElementById(inputId);
  const out = document.getElementById(elsewhereId);
  input.setAttribute("autocomplete", "off");
  input.setAttribute("spellcheck", "false");
  let words = queryWords(input.value), token = 0;
  input.addEventListener("input", () => { words = queryWords(input.value); onChange(); });
  return {
    get active() { return words.length > 0; },
    matches: (...texts) => matchWords(words, texts.filter(Boolean).join(" ")),
    mark: text => highlight(text, words),
    async showElsewhere(shownIds, label) {
      const t = ++token;
      const html = await elsewhereHTML(words, shownIds, label);
      if (t === token) out.innerHTML = html;                        // ignore answers to older keystrokes
    },
  };
}

/* Units that match the search but aren't on this page, as small links: "Not in this list: ...". */
async function elsewhereHTML(words, shownIds, why) {
  if (!words.length) return "";
  const shown = new Set(shownIds);
  const units = (await allUnits()).filter(u => !shown.has(u.id) && words.every(w => u.hay.includes(w)));
  if (!units.length) return "";
  const more = units.length > 12 ? ` <span class="muted">+${units.length - 12} more</span>` : "";
  return `<div class="elsewhere"><span class="muted">${esc(why)}</span>` + units.slice(0, 12).map(u =>
    `<a class="mini" href="unit.html?id=${u.id}"><img loading="lazy" src="sprites/thumb/${u.id}.png" alt="" onerror="this.remove()">
      <span>${highlight(u.name, words)} <em>${esc(u.form)}</em></span></a>`).join("") + more + `</div>`;
}

async function setupUnitJump() {
  const input = document.getElementById("unitjump");
  if (!input) return;
  input.removeAttribute("list");
  document.getElementById("unitlist")?.remove();
  input.setAttribute("autocomplete", "off");
  input.setAttribute("spellcheck", "false");
  input.placeholder = "Search units…";

  const wrap = document.createElement("div");
  wrap.className = "jump";
  input.replaceWith(wrap);
  wrap.append(input);
  const box = document.createElement("div");
  box.className = "jump-list";
  box.setAttribute("role", "listbox");
  wrap.append(box);

  let units = null, hits = [], sel = 0;
  const load = async () => units ??= await allUnits();

  function score(u, words) {
    let s = u.lname === words.join(" ") ? 200 : 0;                     // exact name first
    if (u.lname.startsWith(words[0])) s += 100;                      // name starts with the first word
    for (const w of words) if (new RegExp(`(^|[^a-z0-9])${escRe(w)}`).test(u.lname)) s += 20;   // word starts
    if (u.form === "NV") s += 8; else if (u.form === "Brave Shift") s += 6;
    return s + u.rarity - u.lname.length / 100;                       // shorter names first on ties
  }

  function show() {
    const words = queryWords(input.value);
    if (!words.length || !units) { box.classList.remove("open"); hits = []; return; }
    hits = units.filter(u => words.every(w => u.hay.includes(w)))
      .map(u => [score(u, words), u]).sort((a, b) => b[0] - a[0]).slice(0, 12).map(x => x[1]);
    sel = 0;
    box.innerHTML = hits.length ? hits.map((u, i) => `
      <a class="jump-item${i === sel ? " sel" : ""}" role="option" href="unit.html?id=${u.id}" data-i="${i}">
        <span class="jump-thumb"><img loading="lazy" src="sprites/thumb/${u.id}.png" alt="" onerror="this.remove()"></span>
        <span class="jump-text"><span class="jump-name">${highlight(u.name, words)}</span>
          <span class="jump-meta">${esc(u.form)} · ${esc(u.id)}</span></span>
      </a>`).join("") : `<div class="jump-empty">No unit matches</div>`;
    box.classList.add("open");
  }

  function move(d) {
    if (!hits.length) return;
    sel = (sel + d + hits.length) % hits.length;
    box.querySelectorAll(".jump-item").forEach((el, i) => el.classList.toggle("sel", i === sel));
    box.querySelector(".sel")?.scrollIntoView({ block: "nearest" });
  }

  input.addEventListener("focus", async () => { await load(); show(); });
  input.addEventListener("input", async () => { await load(); show(); });
  input.addEventListener("keydown", e => {
    if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
    else if (e.key === "Enter" && hits[sel]) { location.href = `unit.html?id=${hits[sel].id}`; }
    else if (e.key === "Escape") { box.classList.remove("open"); input.blur(); }
  });
  box.addEventListener("mousemove", e => {
    const it = e.target.closest(".jump-item");
    if (it && +it.dataset.i !== sel) { sel = +it.dataset.i; move(0); }
  });
  document.addEventListener("pointerdown", e => { if (!wrap.contains(e.target)) box.classList.remove("open"); });
}
setupUnitJump();

/* Ownership notice at the bottom of every page */
(function siteFooter() {
  const f = document.createElement("footer");
  f.className = "site-foot";
  f.innerHTML = `Fan-made, non-commercial site. FINAL FANTASY BRAVE EXVIUS and all of its sprites, icons, names and game data are © SQUARE ENIX CO., LTD.
    I don't own any of them. This site is not affiliated with or endorsed by Square Enix.`;
  document.body.append(f);
})();

/* ---- leader skills and unit tags (tools/leaders.py) ---- */
let _tags;
const allTags = () => _tags ??= getJSON("data/tags.json").then(list => new Map(list.map(t => [t.id, t])));
const TAG_GROUPS = ["Element", "Role", "Series", "Unique", "Other"];
const tagName = (tags, id) => tags.get(id)?.name ?? `Tag ${id}`;
const tagLink = (tags, id, cls = "") => `<a class="tag ${cls}" href="tag.html?id=${esc(id)}">${esc(tagName(tags, id))}</a>`;
/* who: OR-list of AND-terms, [["40000024","10000003"],["10000001"]] -> "Royal Arms + Lightning or Fire" */
const whoHTML = (tags, who) => who.map(term => term.map(t => tagLink(tags, t)).join(`<span class="and">+</span>`)).join(`<span class="or">or</span>`);
const whoMatches = (who, unitTags) => who.some(term => term.every(t => unitTags.has(t)));
/* {ATK:1700, MAG:1700, DEF:200, SPR:200} -> [["ATK/MAG", 1700], ["DEF/SPR", 200]] */
function statGroups(stats) {
  const by = new Map();
  for (const k of ["HP", "MP", "ATK", "MAG", "DEF", "SPR"]) if (stats[k]) by.set(stats[k], [...(by.get(stats[k]) || []), k]);
  return [...by].map(([v, ks]) => [ks.join("/"), v]);
}
const statsHTML = stats => statGroups(stats).map(([k, v]) => `<span class="stat">${esc(k)} <b>+${v.toLocaleString()}%</b></span>`).join("");
const leaderLinesHTML = (tags, ls, mark = () => false) => ls.lines.map((l, i) =>
  `<div class="lsline${mark(l, i) ? " hit" : ""}"><span class="who">${whoHTML(tags, l.who)}</span><span class="stats">${statsHTML(l.stats)}</span></div>`).join("");
