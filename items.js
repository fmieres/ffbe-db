/* Items: equipment and materia (data/items.json rows from tools/build_items.py:
   [key, name, group, type, rarity, icon, stats, ability names, source types, TMR/STMR unit names]),
   filtered by kind, type, source, stats given and a search over item, ability and TMR unit names. */
const GROUPS = ["Weapon", "Armor", "Accessory", "Materia"];
const SOURCES = ["TMR", "STMR", "NV EX rank", "Vortex", "Story", "Special mission", "Town quest", "Chest", "Craft", "Shop",
  "Exchange", "Colosseum", "Unknown"];
const STAT_KEYS = ["HP", "MP", "ATK", "DEF", "MAG", "SPR"];
const CONTROLS = ["q", "type", "abil", "sort"];
const PAGE = 120;
const groups = new Set(), srcs = new Set(), stats = new Set();
let items = [], search, shown = PAGE;

const srcTag = t => `<span class="src ${{ TMR: "tmr", STMR: "tmr", "NV EX rank": "tmr", Vortex: "vortex", Story: "story",
  "Town quest": "story", Chest: "story", Craft: "craft", Shop: "shop", Exchange: "shop" }[t] || "other"}">${esc(t)}</span>`;

function tile(i) {
  const [key, name, group, type, rarity, icon, st, abil, from, tm] = i;
  return `<div class="ittile">
    <a class="withicon itname" href="item.html?id=${key}" data-card="item:${key}">${skillIcon(icon)}<b>${search.mark(name)}</b></a>
    <div class="meta">${esc(type)}${rarity ? ` · ${"★".repeat(Math.min(rarity, 10))}` : ""}</div>
    ${Object.keys(st).length ? `<div class="vcstats">${itemStatsHTML(st)}</div>` : ""}
    ${abil.length ? `<div class="itabil">${abil.slice(0, 4).map(a => search.mark(a)).join(" · ")}${abil.length > 4 ? ` <span class="muted">+${abil.length - 4}</span>` : ""}</div>` : ""}
    <div class="itsrc">${from.length ? from.map(srcTag).join("") : `<span class="muted">No known source</span>`}${tm.length ? ` <span class="muted">${tm.map(n => search.mark(n)).join(", ")}</span>` : ""}</div>
  </div>`;
}

function render(keepCount) {
  if (!keepCount) shown = PAGE;
  const type = document.getElementById("type").value, abil = document.getElementById("abil").checked;
  const sort = document.getElementById("sort").value;
  const out = items.filter(i => (!groups.size || groups.has(i[2])) && (!type || i[3] === type)
    && (!srcs.size || [...srcs].some(s => s === "Unknown" ? !i[8].length : i[8].includes(s)))
    && [...stats].every(k => i[6][k.toLowerCase()]) && (!abil || i[7].length)
    && search.matches(i[1], i[7].join(" "), i[9].join(" ")));
  if (sort === "rarity") out.sort((a, b) => b[4] - a[4] || a[1].localeCompare(b[1]));
  else if (sort !== "name") out.sort((a, b) => (b[6][sort] || 0) - (a[6][sort] || 0) || a[1].localeCompare(b[1]));
  document.getElementById("summary").textContent = `${out.length.toLocaleString()} items`;
  document.getElementById("results").innerHTML = out.slice(0, shown).map(tile).join("")
    || `<p class="muted">No item matches these filters.</p>`;
  const more = document.getElementById("more");
  more.hidden = out.length <= shown;
  more.textContent = `Show more (${(out.length - shown).toLocaleString()} left)`;
  pageState.save({ kind: groups, from: srcs, gives: stats, ...controlState(CONTROLS) });
}

(async () => {
  items = await getJSON("data/items.json");
  const types = [...new Set(items.map(i => i[3]))].sort();
  document.getElementById("type").innerHTML += types.map(t => `<option>${esc(t)}</option>`).join("");
  pageState.list("kind").forEach(v => groups.add(v));
  pageState.list("from").forEach(v => srcs.add(v));
  pageState.list("gives").forEach(v => stats.add(v));
  restoreControls(CONTROLS);
  chipGroup(document.getElementById("f-group"), GROUPS, groups, "", () => render());
  chipGroup(document.getElementById("f-src"), SOURCES, srcs, "", () => render());
  chipGroup(document.getElementById("f-stat"), STAT_KEYS, stats, "", () => render());
  search = pageSearch("q", null, () => render());
  for (const id of ["type", "abil", "sort"]) document.getElementById(id).addEventListener("input", () => render());
  document.getElementById("more").onclick = () => { shown += PAGE * 2; render(true); };
  render();
  keepScroll();
})();
