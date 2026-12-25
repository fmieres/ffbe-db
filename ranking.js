const ROLES = ["Physical", "Magic", "Healer", "Buffer", "Debuffer", "Tank"];
const roles = new Set();
let data, search;
const CONTROLS = ["q", "ingame", "debuff"];

function render() {
  const inGame = document.getElementById("ingame").checked;
  const debuff = document.getElementById("debuff").checked;
  const rows = data.rows.filter(r =>
    (!inGame || r.unit) && (!debuff || r.auto_debuff) &&
    (!roles.size || [...roles].every(x => r.roles.includes(x))) &&
    search.matches(r.name, r.jp_name, r.unit));
  document.getElementById("summary").textContent = `${rows.length} of ${data.rows.length} ranked NV units`;
  document.getElementById("rows").innerHTML = rows.map(r => {
    const medal = r.rank <= 3 ? ` medal m${r.rank}` : "";
    const name = r.unit
      ? `<a href="unit.html?id=${r.unit}">${search.mark(r.name)}</a>`
      : `<span class="muted">not in this version</span>`;
    const sprite = r.unit ? `<img class="thumb" loading="lazy" src="sprites/${spriteId(r.unit)}.webp" alt="" onerror="this.remove()">` : "";
    return `<tr class="${r.unit ? "" : "absent"}">
      <td class="num rank${medal}">${r.rank}</td>
      <td class="thumbcell">${sprite}</td>
      <td>${name}${r.auto_debuff ? ` <span class="badge ex" title="Has passives that debuff enemies automatically">auto-debuff</span>` : ""}
        <div class="jp">${esc(r.jp_name)}</div></td>
      <td>${r.roles.map(x => `<span class="role r-${x}">${esc(x)}</span>`).join("")}</td>
      <td class="num score">${r.score}</td>
    </tr>`;
  }).join("") || `<tr><td colspan="5" class="muted">No ranked unit matches.</td></tr>`;
  search.showElsewhere(rows.map(r => r.unit).filter(Boolean), "Not in these results:");
  pageState.save({ role: roles, ...controlState(CONTROLS) });
}

(async () => {
  data = await getJSON("data/ranking.json");
  const day = new Date(data.fetched).toISOString().slice(0, 10);
  document.getElementById("source").innerHTML =
    `Order and scores from <a href="${esc(data.source)}" target="_blank" rel="noopener">altema.jp</a> (JP, read ${day}). ` +
    `Units released in JP after the 11.0.0 client aren't in FFBE JP Offline.`;
  pageState.list("role").forEach(v => roles.add(v));
  restoreControls(CONTROLS);
  chipGroup(document.getElementById("f-role"), ROLES, roles, "", render);
  search = pageSearch("q", "elsewhere", render);
  for (const id of ["ingame", "debuff"]) document.getElementById(id).addEventListener("input", render);
  render();
  keepScroll();
})();
