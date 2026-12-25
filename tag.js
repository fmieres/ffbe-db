/* One tag: the JP units that have it, and the leader skills that boost it */
let units = [], search;

function render() {
  const nvOnly = document.getElementById("nv").checked;
  const list = units.filter(u => (!nvOnly || u.form.startsWith("NV")) && search.matches(u.name, u.form, u.id));
  document.getElementById("count").textContent = `${list.length} of ${units.length} units`;
  document.getElementById("grid").innerHTML = list.map(u => `<a class="unitcell" href="unit.html?id=${u.id}">
      <img loading="lazy" src="sprites/thumb/${spriteId(u.id)}.webp" alt="" onerror="this.style.visibility='hidden'">
      <span class="uname">${search.mark(u.name)}</span><span class="meta">${esc(u.form)}</span></a>`).join("")
    || `<p class="muted">No unit matches.</p>`;
  pageState.save({ id: pageState.get("id"), ...controlState(["q", "nv"]) });
}

(async () => {
  const id = pageState.get("id"), page = document.getElementById("page");
  const [tags, all, leaders] = await Promise.all([allTags(), allUnits(), getJSON("data/leaders.json")]);
  const t = tags.get(id);
  if (!t) { page.innerHTML = `<p class="muted">Tag not found. <a href="tags.html">All tags</a></p>`; return; }
  document.title = `${t.name} · FFBE JP Offline DB`;
  const byId = new Map(all.map(u => [u.id, u]));
  units = t.units.map(i => byId.get(i)).filter(Boolean).sort((a, b) => b.id.localeCompare(a.id));   // newest first
  const boosting = Object.values(leaders.skills).filter(ls => ls.lines.some(l => l.who.some(term => term.includes(id))));
  const leaderUnits = new Map();
  for (const u of leaders.units) leaderUnits.set(u.leader, [...(leaderUnits.get(u.leader) || []), u]);

  page.innerHTML = `
    <p class="muted" style="margin:0"><a href="tags.html">← All tags</a> · ${esc(t.group)}</p>
    <h1>${esc(t.name)}</h1>
    ${t.inferred ? `<p class="muted">The game data has no name for this tag; it was named after its units.</p>` : ""}
    <p class="muted">${boosting.length ? `<a href="leaders.html?tag=${esc(id)}">${boosting.length} leader skill${boosting.length > 1 ? "s" : ""} boost this tag →</a>` : "No leader skill boosts this tag."}</p>
    <div class="filters panel"><div class="filter-row">
      <span class="label">Search</span><input id="q" type="text" placeholder="Unit name · words in any order">
      <label style="margin-left:14px"><input type="checkbox" id="nv"> NV forms only</label>
    </div></div>
    <p class="summary" id="count"></p>
    <div class="unitgrid" id="grid"></div>`;
  restoreControls(["q", "nv"]);
  search = pageSearch("q", null, render);
  document.getElementById("nv").addEventListener("input", render);
  render();
  keepScroll();
})();
