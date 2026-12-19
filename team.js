/* Team builder: up to 5 units (?u=id,id,...) and the leader skills that boost at least one of them.
   A leader skill line boosts a member when one of its tag terms is all on that member (whoMatches);
   A member's numbers are its strongest line's per stat, which is what the game does (docs/team_builder_plan.md). */
const MAX = 5;
let leaderId = "";                                   // the leader skill counted in the stats ("" = none)
const team = [];                                    // unit page JSON of each member, in slot order
const stats = new Set(), show = new Set();
const CONTROLS = ["sort"];
const SHOW_ALL = "Boosts all members", SHOW_MINE = "Leader in my team";
let data, tags;

const loadUnit = id => getJSON(`data/unit/${id}.json`).then(u => ({ ...u, tagSet: new Set(u.tags) }));

/* ---- the five slots and the unit picker ---- */
function drawTeam() {
  const box = document.getElementById("team");
  const slots = team.map((u, i) => `<div class="slot filled">
      <a class="slot-link" href="unit.html?id=${esc(u.id)}" title="Open ${esc(u.name)}'s page">
        <img src="sprites/thumb/${esc(u.id)}.png" alt="" onerror="this.remove()">
        <span class="slot-name">${esc(u.name)}</span><span class="slot-form">${esc(u.form)}</span></a>
      <button type="button" class="chip slot-gear" data-gear="${i}">${esc(Builder.summary(u))}</button>
      <button class="slot-x" data-drop="${i}" title="Remove from team" aria-label="Remove ${esc(u.name)}">×</button>
    </div>`);
  if (team.length < MAX) slots.push(`<div class="slot add"><div class="jump teampick">
      <input id="pick" type="text" placeholder="Add a unit…" autocomplete="off" spellcheck="false">
      <div class="jump-list" role="listbox"></div></div>
      <div class="slot-form">${team.length} / ${MAX}</div></div>`);
  for (let i = team.length + 1; i < MAX; i++) slots.push(`<div class="slot empty"></div>`);
  box.innerHTML = slots.join("") + (team.length ? `<button class="chip clearteam" id="clearteam">Clear team</button>` : "");
  setupPicker();
  drawTeamTags();
}

/* the tags in the team, by group, with which members have each; tags every member shares first */
function drawTeamTags() {
  const box = document.getElementById("teamtags");
  if (!team.length) { box.innerHTML = ""; return; }
  const who = new Map();
  for (const u of team) for (const t of u.tags) who.set(t, [...(who.get(t) || []), u]);
  const untagged = team.filter(u => !u.tags.length);
  const rows = TAG_GROUPS.map(g => [g, [...who].filter(([t]) => tags.get(t)?.group === g)
      .sort((a, b) => b[1].length - a[1].length || tagName(tags, a[0]).localeCompare(tagName(tags, b[0])))])
    .filter(([, ts]) => ts.length);
  box.innerHTML = `<h2>Team tags</h2><div class="panel teamtags">
    ${rows.map(([g, ts]) => `<div class="filter-row"><span class="label">${esc(g)}</span><span class="ttags">${ts.map(([t, us]) =>
      `<span class="ttag${us.length === team.length && team.length > 1 ? " all" : ""}" title="${esc(us.map(u => `${u.name} (${u.form})`).join(", "))}">
        ${tagLink(tags, t)}<span class="tfaces">${us.map(u => `<img src="sprites/thumb/${esc(u.id)}.png" alt="${esc(u.name)}" onerror="this.remove()">`).join("")}</span></span>`).join("")}</span></div>`).join("")
      || `<p class="muted" style="margin:0">No tags in this team.</p>`}
    ${untagged.length ? `<p class="muted" style="margin:8px 0 0;font-size:12px">No tags in the game data, so no leader skill boosts them: ${untagged.map(u =>
      `<a href="unit.html?id=${esc(u.id)}">${esc(u.name)} (${esc(u.form)})</a>`).join(", ")}</p>` : ""}
  </div>`;
}

function setupPicker() {
  const input = document.getElementById("pick");
  if (!input) return;
  const list = input.nextElementSibling;
  let units = null, hits = [], sel = 0;
  const score = (u, words) => (u.lname.startsWith(words[0]) ? 100 : 0) + (u.form === "NV" ? 8 : u.form === "Brave Shift" ? 6 : 0) + u.rarity - u.lname.length / 100;
  const draw = () => {
    const words = queryWords(input.value);
    if (!words.length || !units) { list.classList.remove("open"); hits = []; return; }
    const inTeam = new Set(team.map(u => u.id));
    hits = units.filter(u => !inTeam.has(u.id) && words.every(w => u.hay.includes(w)))
      .map(u => [score(u, words), u]).sort((a, b) => b[0] - a[0]).slice(0, 12).map(x => x[1]);
    sel = 0;
    list.innerHTML = hits.length ? hits.map((u, i) => `<a class="jump-item${i ? "" : " sel"}" role="option" href="#" data-i="${i}">
        <span class="jump-thumb"><img loading="lazy" src="sprites/thumb/${u.id}.png" alt="" onerror="this.remove()"></span>
        <span class="jump-text"><span class="jump-name">${highlight(u.name, words)}</span><span class="jump-meta">${esc(u.form)} · ${esc(u.id)}</span></span>
      </a>`).join("") : `<div class="jump-empty">No unit matches</div>`;
    list.classList.add("open");
  };
  const mark = () => list.querySelectorAll(".jump-item").forEach((el, i) => el.classList.toggle("sel", i === sel));
  input.addEventListener("focus", async () => { units ??= await allUnits(); draw(); });
  input.addEventListener("input", async () => { units ??= await allUnits(); draw(); });
  input.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" && hits.length) { e.preventDefault(); sel = (sel + 1) % hits.length; mark(); }
    else if (e.key === "ArrowUp" && hits.length) { e.preventDefault(); sel = (sel - 1 + hits.length) % hits.length; mark(); }
    else if (e.key === "Enter" && hits[sel]) { e.preventDefault(); add(hits[sel].id); }
    else if (e.key === "Escape") { list.classList.remove("open"); input.blur(); }
  });
  list.addEventListener("pointerdown", e => {               // pointerdown: before the input loses focus
    const it = e.target.closest(".jump-item");
    if (it) { e.preventDefault(); add(hits[+it.dataset.i].id); }
  });
  input.addEventListener("blur", () => setTimeout(() => list.classList.remove("open"), 150));
}

async function add(id) {
  if (team.length >= MAX || team.some(u => u.id === id)) return;
  const [u] = await Promise.all([loadUnit(id), Builder.load()]);
  if (team.length >= MAX || team.some(x => x.id === id)) return;      // added twice while loading
  Builder.give(u);
  team.push(u);
  Builder.show(team.length - 1);
  refresh();
  document.getElementById("pick")?.focus();
}

document.addEventListener("click", e => {
  const drop = e.target.closest("[data-drop]");
  if (drop) { team.splice(+drop.dataset.drop, 1); refresh(); }
  if (e.target.closest("#clearteam")) { team.length = 0; leaderId = ""; refresh(); }
  const lead = e.target.closest("[data-lead]");
  if (lead) { leaderId = leaderId === lead.dataset.lead ? "" : lead.dataset.lead; refresh(); }
});

/* the leader skill in use, as [HP, MP, ATK, DEF, MAG, SPR] for one member; null when it does not boost it */
function leaderStats(u) {
  const lines = data.skills[leaderId]?.lines.filter(l => whoMatches(l.who, u.tagSet)) || [];
  const t = totals(lines);
  return lines.length ? ["HP", "MP", "ATK", "DEF", "MAG", "SPR"].map(k => t[k] || 0) : null;
}
const refresh = () => { drawTeam(); Builder.draw(); render(); };

/* ---- leader skills for this team ---- */
function totals(lines) {                           // per stat, the strongest line that hits one member
  const out = {};
  for (const l of lines) for (const [k, v] of Object.entries(l.stats)) out[k] = Math.max(out[k] || 0, v);
  return out;
}
const best = (t, keys) => Math.max(0, ...keys.map(k => t[k] || 0));

function render() {
  const results = document.getElementById("results"), summary = document.getElementById("summary");
  document.getElementById("tfilters").hidden = !team.length;
  pageState.save({ u: team.map(u => u.id), lead: leaderId, ...Builder.state(), stat: stats, show, ...controlState(CONTROLS) });
  if (!team.length) {
    summary.textContent = "";
    results.innerHTML = `<p class="muted">Add a unit to see which leader skills boost your team.</p>`;
    return;
  }
  const sort = document.getElementById("sort").value;
  const key = sort === "def" ? ["DEF", "SPR"] : ["ATK", "MAG"];
  const ids = new Set(team.map(u => u.id));
  const cards = [];
  for (const [id, ls] of Object.entries(data.skills)) {
    const members = team.map(u => {
      const lines = ls.lines.filter(l => whoMatches(l.who, u.tagSet));
      return lines.length ? { u, lines, t: totals(lines) } : null;
    }).filter(Boolean);
    if (!members.length) continue;
    if (show.has(SHOW_ALL) && members.length < team.length) continue;
    const leaders = data.byLeader.get(id) || [];
    const mine = leaders.filter(l => ids.has(l.unit));
    if (show.has(SHOW_MINE) && !mine.length) continue;
    if ([...stats].some(k => !members.some(m => m.t[k]))) continue;
    const power = members.reduce((n, m) => n + best(m.t, key), 0);   // summed over the members it boosts
    cards.push({ id, ls, leaders, mine, members, power });
  }
  cards.sort((a, b) => (b.id === leaderId) - (a.id === leaderId) || (sort === "members" ? b.members.length - a.members.length : 0)
    || b.power - a.power || b.mine.length - a.mine.length || a.ls.name.localeCompare(b.ls.name));

  summary.textContent = `${cards.length} leader skills boost at least one member` +
    (cards.some(c => c.mine.length) ? ` · ${cards.filter(c => c.mine.length).length} of them led by a unit in your team` : "");
  results.innerHTML = cards.map(({ id, ls, leaders, mine, members }) => {
    const hit = new Set(members.flatMap(m => m.lines));
    return `<div class="card lscard teamcard${mine.length ? " mine" : ""}">
      <div class="leaders">${leaders.map(u => `<a class="who${ids.has(u.unit) ? " inteam" : ""}" href="unit.html?id=${u.unit}">
        <img class="thumb" loading="lazy" src="sprites/thumb/${u.unit}.png" alt="" onerror="this.remove()">
        <span><span class="uname">${esc(u.name)}</span><span class="meta">${esc(u.form)}${ids.has(u.unit) ? ` · <b class="intag">in your team</b>` : ""}</span></span></a>`).join("")
        || `<span class="muted">No JP unit has it</span>`}</div>
      <div>
        <div class="withicon">${skillIcon(ls.icon, "small")}<b>${esc(ls.name)}</b>
          <span class="count ${members.length === team.length ? "all" : ""}">${members.length} / ${team.length} boosted</span>
          <button type="button" class="chip${id === leaderId ? " on" : ""}" data-lead="${esc(id)}">${id === leaderId ? "Counted in stats" : "Count in stats"}</button></div>
        <div class="lslines">${leaderLinesHTML(tags, ls, l => hit.has(l))}</div>
        <div class="boosted">${members.map(m => `<a class="bmember" href="unit.html?id=${esc(m.u.id)}" title="${esc(m.u.name)} (${esc(m.u.form)})">
          <img src="sprites/thumb/${esc(m.u.id)}.png" alt="" onerror="this.remove()">
          <span><span class="bname">${esc(m.u.name)}</span>${statsHTML(m.t)}${m.lines.length > 1 ? `<span class="muted" title="More than one line boosts this unit; the numbers are the strongest one">+${m.lines.length - 1} line</span>` : ""}</span></a>`).join("")}</div>
      </div>
    </div>`;
  }).join("") || `<p class="muted">No leader skill boosts ${team.length > 1 ? "these units with these filters" : "this unit"}.</p>`;
}

(async () => {
  let ids;
  [data, tags] = await Promise.all([getJSON("data/leaders.json"), allTags()]);
  data.byLeader = new Map();
  for (const u of data.units) data.byLeader.set(u.leader, [...(data.byLeader.get(u.leader) || []), u]);

  pageState.list("stat").forEach(k => stats.add(k));
  pageState.list("show").forEach(k => show.add(k));
  restoreControls(CONTROLS);
  ids = [...new Set(pageState.list("u"))].slice(0, MAX);
  const kits = new Map(pageState.list("u").map((id, i) => [id, pageState.get(`k${i}`)]));
  if (ids.length) await Builder.load();
  team.push(...(await Promise.all(ids.map(id => loadUnit(id).catch(() => null)))).filter(Boolean));
  for (const u of team) Builder.give(u, kits.get(u.id));
  leaderId = data.skills[pageState.get("lead")] ? pageState.get("lead") : "";
  Builder.start(team, () => { drawTeam(); render(); }, leaderStats);

  chipGroup(document.getElementById("f-stat"), ["ATK", "MAG", "DEF", "SPR", "HP"], stats, "", render);
  chipGroup(document.getElementById("f-show"), [SHOW_ALL, SHOW_MINE], show, "", render);
  document.getElementById("sort").addEventListener("input", render);
  refresh();
  keepScroll();
})();
