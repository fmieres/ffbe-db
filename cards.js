/* Vision cards: one tile per card, filtered by effect group, stats given, series, who the abilities are for (the requirement
   kinds in tools/build_cards.py REQ_KINDS), and a search over card, song, ability and effect text. */
const STAT_KEYS = ["HP", "MP", "ATK", "DEF", "MAG", "SPR"];
const CONTROLS = ["q", "req", "sort"];
const COLLABS = "Collabs";             // the chip for every series outside Final Fantasy (see isCollabId)
const REQ_GROUPS = [["role", "Role"], ["gender", "Gender"], ["rarity", "Rarity"], ["weapon", "Weapon equipped"],
  ["series", "Series"], ["tag", "Category"], ["unit", "One unit"], ["other", "Other"]];
const groups = new Set(), stats = new Set(), series = new Set();
let cards = [], search;

const allAbilities = c => c.levels.flatMap(l => l.abilities.map(a => ({ ...a, level: l.level })));
const maxStat = (c, k) => c.stats[k]?.[1] || 0;

const reqOk = (a, req) => !req || (req === "none" ? !a.cond : (a.cond?.reqs || []).some(r => r.k === req));

/* the abilities that make the card match the effect and requirement filters (all of them when neither is on) */
function hits(c, req) {
  return allAbilities(c).filter(a => (!groups.size || a.groups.some(g => groups.has(g))) && reqOk(a, req));
}

/* short badge text: "Mage", "FFBE", "Male + FFBE"; long lists (several units) stay "req" with the full text on hover */
function reqShort(cond) {
  const r = cond.reqs || [];
  if (!r.length || r.length > 2 || r.some(x => x.k.startsWith("unit:"))) return "req";
  return r.map(x => x.l.replace(/^[^:]+: /, "")).join(" / ");
}

const isCollabId = id => Number(id) >= 20000;      // 2xxxx collabs, 9xxxx the Global ones
const isCollab = c => isCollabId(c.series_id);

/* Any of the chosen series. Collabs alone means all of them; with some collab titles chosen too, only those. */
function seriesOk(c) {
  if (!series.size || series.has(c.series)) return true;
  return series.has(COLLABS) && isCollab(c) && !cards.some(x => isCollab(x) && series.has(x.series));
}

/* Series chips: FFBE, the numbered games, the spin-offs, then Collabs, which opens a second row with each collab title. */
function seriesChips() {
  const ids = new Map(), count = new Map();
  for (const c of cards) { ids.set(c.series, c.series_id); count.set(c.series, (count.get(c.series) || 0) + 1); }
  const order = s => s === "FFBE" ? 0 : Number(ids.get(s));
  const names = [...ids.keys()].sort((a, b) => order(a) - order(b));
  const collabs = names.filter(s => isCollabId(ids.get(s))).sort((a, b) => a.localeCompare(b));
  count.set(COLLABS, collabs.reduce((n, s) => n + count.get(s), 0));
  for (const s of [...series]) if (!count.has(s)) series.delete(s);       // unknown name in the link
  if (collabs.some(s => series.has(s))) series.add(COLLABS);              // open the row for a link to one title
  const box = document.getElementById("f-series"), more = document.getElementById("f-collab");
  const chip = s => `<button class="chip${series.has(s) ? " on" : ""}" data-v="${esc(s)}" aria-pressed="${series.has(s)}">${esc(s)} <small>${count.get(s)}</small></button>`;
  const draw = () => {
    box.innerHTML = [...names.filter(s => !isCollabId(ids.get(s))), COLLABS].map(chip).join("");
    more.innerHTML = collabs.map(chip).join("");
    document.getElementById("collabrow").hidden = !series.has(COLLABS);
  };
  for (const el of [box, more]) el.addEventListener("click", e => {
    const v = e.target.closest(".chip")?.dataset.v;
    if (!v) return;
    if (!series.delete(v)) series.add(v);
    else if (v === COLLABS) collabs.forEach(s => series.delete(s));
    draw();
    render();
  });
  draw();
}

function tile(c, shown) {
  const st = STAT_KEYS.filter(k => c.stats[k.toLowerCase()]).map(k =>
    `<span class="stat">${k} <b>+${maxStat(c, k.toLowerCase()).toLocaleString()}</b></span>`).join("");
  const names = [];
  for (const a of shown) if (!names.some(n => n.name === a.name)) names.push(a);
  return `<a class="vctile" href="card.html?id=${c.id}">
    ${c.art ? `<img class="vcthumb" loading="lazy" src="cards/thumb/${c.id}.webp" alt="">` : `<span class="vcthumb none">?</span>`}
    <span class="vcbody">
      <span class="vcname">${search.mark(c.name)}</span>
      <span class="meta">${esc(c.series)} · No. ${c.no}${c.max_level > 1 ? ` · Lv ${c.max_level}` : ""}${search.active && c.song && search.matches(c.song) ? `<br>${search.mark(c.song)}` : ""}</span>
      <span class="vcstats">${st}</span>
      <span class="vcabil">${names.slice(0, 5).map(a => `<span class="withicon">${skillIcon(a.icon, "small")}<span>${search.mark(a.name)}${a.cond ? ` <span class="badge req" title="${esc(a.cond.text)}">${esc(reqShort(a.cond))}</span>` : ""}</span></span>`).join("")}${names.length > 5 ? `<span class="muted">+${names.length - 5} more</span>` : ""}</span>
    </span>
  </a>`;
}

function render() {
  const req = document.getElementById("req").value;
  const sort = document.getElementById("sort").value;
  const out = [];
  for (const c of cards) {
    if (!seriesOk(c)) continue;
    if ([...stats].some(k => !c.stats[k.toLowerCase()])) continue;
    const shown = hits(c, req);
    if ((groups.size || req) && !shown.length) continue;
    if (!search.matches(c.name, c.series, c.hay)) continue;
    out.push({ c, shown });
  }
  const byStat = k => (a, b) => maxStat(b.c, k) - maxStat(a.c, k) || a.c.no - b.c.no;
  out.sort(sort === "no" ? (a, b) => a.c.no - b.c.no : sort === "new" ? (a, b) => b.c.order - a.c.order
    : sort === "name" ? (a, b) => a.c.name.localeCompare(b.c.name) : byStat(sort));
  document.getElementById("summary").textContent = `${out.length} vision cards`;
  document.getElementById("results").innerHTML = out.map(({ c, shown }) => tile(c, shown)).join("")
    || `<p class="muted">No vision card matches these filters.</p>`;
  pageState.save({ effect: groups, gives: stats, series, ...controlState(CONTROLS) });
}

(async () => {
  cards = await getJSON("data/cards.json");
  cards.forEach((c, i) => {
    // id prefix = release batch: higher is newer. The Global block (No. 9001+) and the EXP card (id 900…) have no date: last
    c.order = c.no > 9000 || c.id.startsWith("900") ? i : Number(c.id.slice(0, 3)) * 1e6 + i;
    c.hay = allAbilities(c).map(a => `${a.name} ${a.effects.join(" ")} ${a.cond?.text || ""}`).join(" ")
      + " " + c.rewards.map(r => r.name).join(" ") + " " + (c.song || "");
  });
  const count = new Map();
  for (const c of cards) for (const g of new Set(allAbilities(c).flatMap(a => a.groups))) count.set(g, (count.get(g) || 0) + 1);
  const groupList = [...count.keys()].filter(g => g !== "Other").sort((a, b) => count.get(b) - count.get(a));
  const reqCount = new Map(), reqLabel = new Map();
  for (const c of cards) {
    const keys = new Set();
    for (const a of allAbilities(c)) for (const r of a.cond?.reqs || []) { keys.add(r.k); reqLabel.set(r.k, r.l); }
    keys.forEach(k => reqCount.set(k, (reqCount.get(k) || 0) + 1));
  }
  const reqSel = document.getElementById("req");
  for (const [kind, title] of REQ_GROUPS) {
    const keys = [...reqCount.keys()].filter(k => k.startsWith(kind + ":"))
      .sort((a, b) => reqCount.get(b) - reqCount.get(a) || reqLabel.get(a).localeCompare(reqLabel.get(b)));
    if (!keys.length) continue;
    const word = kind === "role" || kind === "gender" || kind === "rarity" || kind === "series" ? " units" : "";
    reqSel.insertAdjacentHTML("beforeend", `<optgroup label="${title}">${keys.map(k =>
      `<option value="${esc(k)}">${esc(reqLabel.get(k))}${word} (${reqCount.get(k)})</option>`).join("")}</optgroup>`);
  }
  if (pageState.get("nocond") === "1" && !pageState.get("req")) reqSel.value = "none";   // links from before the For filter
  pageState.list("effect").forEach(v => groups.add(v));
  pageState.list("gives").forEach(v => stats.add(v));
  pageState.list("series").forEach(v => series.add(v));
  seriesChips();
  restoreControls(CONTROLS);
  chipGroup(document.getElementById("f-group"), groupList, groups, "", render);
  chipGroup(document.getElementById("f-stat"), STAT_KEYS, stats, "", render);
  search = pageSearch("q", null, render);
  for (const id of ["req", "sort"]) document.getElementById(id).addEventListener("input", render);
  render();
  keepScroll();
})();
