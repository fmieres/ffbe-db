const KINDS = ["White Magic", "Black Magic", "Green Magic", "Blue Magic", "Ability", "Passive"];
const LIMIT = 150;
const kinds = new Set();
let rows = [], search;
const CONTROLS = ["q", "summon", "item", "starter"];

const kindBadge = (kind, lv) => {
  const cls = kind === "Passive" ? "passive" : kind === "Ability" ? "active" : "magic";
  return `<span class="badge ${cls}">${esc(kind)}${lv ? ` Lv ${lv}` : ""}</span>`;
};

function render() {
  const onlySummon = document.getElementById("summon").checked;
  const onlyItem = document.getElementById("item").checked;
  const onlyStarter = document.getElementById("starter").checked;
  const words = search.active;
  let hits = rows.filter(r => (!kinds.size || kinds.has(r.kind)) && (!onlySummon || r.s) && (!onlyItem || r.i) && (!onlyStarter || r.u1)
    && search.matches(r.name));
  if (words) {
    const q = fold(document.getElementById("q").value.trim());
    const rank = r => r.lname === q ? 0 : r.lname.startsWith(q) ? 1 : 2;      // exact, then prefix, then the rest
    hits.sort((a, b) => rank(a) - rank(b) || (b.u + b.s + b.i) - (a.u + a.s + a.i) || a.name.localeCompare(b.name));
  } else {
    // browsing: magic by school and level like the wiki, then by how many learn it
    hits.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.lv - b.lv || (b.u + b.s + b.i) - (a.u + a.s + a.i) || a.name.localeCompare(b.name));
  }
  document.getElementById("summary").textContent = `${hits.length.toLocaleString()} skills`;
  document.getElementById("rows").innerHTML = hits.slice(0, LIMIT).map(r => `<tr>
      <td><a class="withicon" href="skill.html?id=${r.id}">${skillIcon(r.icon)}<span>${search.mark(r.name)}</span></a></td>
      <td>${kindBadge(r.kind, r.lv)}</td>
      <td class="num">${r.u || ""}${r.u1 ? ` <span class="muted" title="Units that have it at Lv 1">(${r.u1} at Lv 1)</span>` : ""}</td>
      <td class="num">${r.s || ""}</td>
      <td class="num">${r.i || ""}</td>
    </tr>`).join("") || `<tr><td colspan="5" class="muted">No skill matches.</td></tr>`;
  pageState.save({ type: kinds, ...controlState(CONTROLS) });
  document.getElementById("more").textContent = hits.length > LIMIT ? `Showing the first ${LIMIT}. Type more of the name to narrow it down.` : "";
}

(async () => {
  rows = (await getJSON("data/skills.json")).map(([id, name, kind, lv, u, u1, s, i, icon]) => ({ id, name, kind, lv, u, u1, s, i, icon, lname: fold(name) }));
  pageState.list("type").forEach(v => kinds.add(v));
  restoreControls(CONTROLS);
  chipGroup(document.getElementById("f-kind"), KINDS, kinds, "", render);
  search = pageSearch("q", null, render);
  for (const id of ["summon", "item", "starter"]) document.getElementById(id).addEventListener("input", render);
  render();
  keepScroll();
})();
