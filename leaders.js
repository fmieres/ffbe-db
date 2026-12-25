/* Leader skills: one card per skill with the units that have it, filtered by the tags it boosts.
   ?for=<unit id> shows the leaders that boost that unit (some line's tags all on the unit). */
const picked = new Set(), stats = new Set();
const CONTROLS = ["q", "sort"];
let data, tags, search, forUnit = null;

const bestOf = (ls, keys, lines = ls.lines) => Math.max(0, ...lines.flatMap(l => keys.map(k => l.stats[k] || 0)));
const mentions = (ls, tag) => ls.lines.some(l => l.who.some(term => term.includes(tag)));

function render() {
  const sort = document.getElementById("sort").value;
  const cards = [];
  for (const [id, ls] of Object.entries(data.skills)) {
    const units = data.byLeader.get(id) || [];
    const hitLines = forUnit ? ls.lines.filter(l => whoMatches(l.who, forUnit.tags)) : ls.lines;
    if (forUnit && !hitLines.length) continue;
    if ([...picked].some(t => !mentions(ls, t))) continue;
    if ([...stats].some(k => !hitLines.some(l => l.stats[k]))) continue;
    if (!search.matches(ls.name, ...units.map(u => u.name))) continue;
    cards.push({ id, ls, units, hitLines });
  }
  const key = sort === "def" ? ["DEF", "SPR"] : ["ATK", "MAG"];
  cards.sort((a, b) => sort === "name" ? a.ls.name.localeCompare(b.ls.name)
    : (bestOf(b.ls, key, b.hitLines) - bestOf(a.ls, key, a.hitLines)) || a.ls.name.localeCompare(b.ls.name));

  document.getElementById("summary").textContent = `${cards.length} leader skills · ${cards.reduce((n, c) => n + c.units.length, 0)} units`;
  document.getElementById("results").innerHTML = cards.map(({ ls, units }) => `<div class="card lscard">
      <div class="leaders">${units.map(u => `<a class="who" href="unit.html?id=${u.unit}">
        <img class="thumb" loading="lazy" src="sprites/thumb/${spriteId(u.unit)}.webp" alt="" onerror="this.remove()">
        <span><span class="uname">${search.mark(u.name)}</span><span class="meta">${esc(u.form)}</span></span></a>`).join("")}</div>
      <div>
        <div class="withicon">${skillIcon(ls.icon, "small")}<b>${search.mark(ls.name)}</b></div>
        <div class="lslines">${leaderLinesHTML(tags, ls, l => forUnit ? whoMatches(l.who, forUnit.tags) : [...picked].some(t => l.who.some(term => term.includes(t))))}</div>
      </div>
    </div>`).join("") || `<p class="muted">No leader skill matches these filters.</p>`;
  pageState.save({ for: forUnit?.id, tag: picked, stat: stats, ...controlState(CONTROLS) });
  search.showElsewhere([...cards.flatMap(c => c.units.map(u => u.unit))], "Not in these results:");
}

(async () => {
  [data, tags] = await Promise.all([getJSON("data/leaders.json"), allTags()]);
  data.byLeader = new Map();
  for (const u of data.units) data.byLeader.set(u.leader, [...(data.byLeader.get(u.leader) || []), u]);

  const used = new Set(Object.values(data.skills).flatMap(ls => ls.lines.flatMap(l => l.who.flat())));
  pageState.list("tag").forEach(t => picked.add(t));
  pageState.list("stat").forEach(k => stats.add(k));
  restoreControls(CONTROLS);
  // tag chips, one row per group, only tags some leader skill boosts
  const box = document.getElementById("f-tags");
  for (const g of TAG_GROUPS) {
    const list = [...tags.values()].filter(t => t.group === g && used.has(t.id));
    if (!list.length) continue;
    const row = document.createElement("div");
    row.className = "filter-row";
    row.innerHTML = `<span class="label">${esc(g)}</span><span class="chips"></span>`;
    box.append(row);
    const names = new Map(list.map(t => [t.name, t.id]));
    const shown = new Set([...picked].filter(id => list.some(t => t.id === id)).map(id => tagName(tags, id)));
    chipGroup(row.querySelector(".chips"), list.map(t => t.name), shown, "", () => {
      for (const t of list) shown.has(t.name) ? picked.add(t.id) : picked.delete(t.id);
      render();
    });
  }
  chipGroup(document.getElementById("f-stat"), ["ATK", "MAG", "DEF", "SPR", "HP"], stats, "", render);

  const fid = pageState.get("for");
  if (fid) {
    try {
      const u = await getJSON(`data/unit/${fid}.bin`);
      forUnit = { id: u.id, tags: new Set(u.tags) };
      document.getElementById("forunit").innerHTML = `<div class="panel highlight forunit">
        <img class="thumb" src="sprites/thumb/${spriteId(u.id)}.webp" alt="" onerror="this.remove()">
        <div>Leaders that boost <a href="unit.html?id=${esc(u.id)}"><b>${esc(u.name)}</b></a> <span class="muted">(${esc(u.form)})</span>
          <div style="margin-top:4px">${u.tags.map(t => tagLink(tags, t)).join("")}</div></div>
        <button class="chip" id="clearfor">Show all leaders</button></div>`;
      document.getElementById("clearfor").onclick = () => { forUnit = null; document.getElementById("forunit").innerHTML = ""; render(); };
    } catch { /* unknown unit: show every leader */ }
  }
  search = pageSearch("q", "elsewhere", render);
  document.getElementById("sort").addEventListener("input", render);
  render();
  keepScroll();
})();
