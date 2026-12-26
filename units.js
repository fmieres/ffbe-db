/* Unit search, the site's first page (data/unit_search.json from tools/build_site.py, names and forms from data/units.json).
   One tile per unit, showing its best form that passes every filter, or a tile per form with "Every form".
   In a row of chips any chosen one is enough, except equipment, where the unit must be able to wear all of them. */
if (["trig", "brk", "imp", "ail", "oth", "minv"].some(k => pageState.get(k))) location.replace("debuffs.html" + location.search);   // links from when the debuff list was here

const STAT_KEYS = ["hp", "mp", "atk", "def", "mag", "spr"];
const ROLES = ["Attacker", "Mage", "Physical Tank", "Magic Tank", "Healer", "Support", "Breaker"];
const GENDERS = ["Other", "Male", "Female"];
const FORMS = ["★ forms", "NV", "NV+", "NVA", "NVA+", "Brave Shift", "Brave Shift+", "SLB", "SLB+"];
const CONTROLS = ["q", "series", "sort", "every"];
const PAGE = 180;
const pick = { element: new Set(), role: new Set(), group: new Set(), event: new Set(), form: new Set(), equip: new Set(), gender: new Set() };
let units = [], search, shown = PAGE;

const any = (set, has) => !set.size || [...set].some(has);
const formKind = u => u.form.startsWith("★") ? FORMS[0] : u.form;

function render(keepCount) {
  if (!keepCount) shown = PAGE;
  const series = document.getElementById("series").value, sort = document.getElementById("sort").value;
  const every = document.getElementById("every").checked, stat = STAT_KEYS.indexOf(sort);
  let out = units.filter(u => (!series || u.series === series)
    && any(pick.element, t => u.tags.has(t)) && any(pick.group, t => u.tags.has(t)) && any(pick.event, t => u.tags.has(t))
    && any(pick.role, r => u.roles.has(r)) && any(pick.form, f => f === formKind(u)) && any(pick.gender, g => g === u.gender)
    && [...pick.equip].every(e => u.equips.has(e))
    && search.matches(u.name, u.form, u.id, u.words));
  const forms = new Map();
  for (const u of out) forms.set(u.family, (forms.get(u.family) || 0) + 1);
  if (!every) {
    const best = new Map(), rank = u => (stat >= 0 ? u.stats[stat] * 100 : 0) + formScore(u.form) * 10 + u.rarity;
    for (const u of out) { const b = best.get(u.family); if (!b || rank(u) > rank(b)) best.set(u.family, u); }
    out = [...best.values()];
  }
  const newest = (a, b) => b.album - a.album || formScore(b.form) - formScore(a.form) || b.rarity - a.rarity;
  out.sort(stat >= 0 ? (a, b) => b.stats[stat] - a.stats[stat] || newest(a, b)
    : sort === "name" ? (a, b) => a.name.localeCompare(b.name) || newest(a, b) : sort === "old" ? (a, b) => newest(b, a) : newest);

  document.getElementById("summary").textContent = every ? `${out.length.toLocaleString()} forms of ${forms.size.toLocaleString()} units` : `${out.length.toLocaleString()} units`;
  document.getElementById("results").innerHTML = out.slice(0, shown).map(u => {
    const n = forms.get(u.family);
    return `<a class="unitcell" href="unit.html?id=${u.id}">
      <img loading="lazy" src="sprites/thumb/${spriteId(u.id)}.webp" alt="" onerror="this.style.visibility='hidden'">
      <span class="uname">${search.mark(u.name)}</span><span class="meta">${esc(u.form)}${!every && n > 1 ? ` · ${n} forms` : ""}</span>${
      stat >= 0 ? `<span class="meta">${sort.toUpperCase()} ${u.stats[stat].toLocaleString()}</span>` : ""}</a>`;
  }).join("") || `<p class="muted">No unit matches these filters.</p>`;
  const more = document.getElementById("more");
  more.hidden = out.length <= shown;
  more.textContent = `Show more (${(out.length - shown).toLocaleString()} left)`;
  const chosen = Object.values(pick).some(s => s.size) || CONTROLS.some(c => c in controlState(CONTROLS));
  document.getElementById("clear").hidden = !chosen;
  pageState.save({ ...pick, ...controlState(CONTROLS), n: shown > PAGE ? shown : "" });
}

(async () => {
  const [data, all] = await Promise.all([getJSON("data/unit_search.json"), allUnits()]);
  const byId = new Map(all.map(u => [u.id, u]));
  units = data.units.map(([id, family, album, title, tags, roles, gender, equips, stats]) => {
    const names = tags.map(t => data.tags[t]);
    return { ...byId.get(id), family, album, series: data.titles[title], tags: new Set(names.map(t => t[0])), gender: GENDERS[gender],
      roles: new Set(roles.map(r => ROLES[r - 1])), equips: new Set(equips.map(e => data.equips[e])), stats,
      words: [data.titles[title], ...names.filter(t => t[1] === "Unique").map(t => t[0])].join(" ") };   // not elements: "Lightning" is also a unit
  });

  const count = new Map(), seen = new Set();
  for (const u of units) {
    if (!u.series || seen.has(u.family)) continue;
    seen.add(u.family);
    count.set(u.series, (count.get(u.series) || 0) + 1);
  }
  document.getElementById("series").insertAdjacentHTML("beforeend", [...count].sort((a, b) => b[1] - a[1])
    .map(([s, n]) => `<option value="${esc(s)}">${esc(s)} (${n})</option>`).join(""));
  const tagsOf = (...groups) => data.tags.filter(t => groups.includes(t[1])).map(t => t[0]);
  const rows = { element: ELEMENTS, role: ROLES, group: tagsOf("Unique"), form: FORMS, equip: data.equips, gender: ["Male", "Female", "Other"],
    event: [...tagsOf("Series").filter(t => /^FFBE\d/.test(t)), ...tagsOf("Other")] };
  for (const k of Object.keys(pick)) pageState.list(k).filter(v => rows[k].includes(v)).forEach(v => pick[k].add(v));
  restoreControls(CONTROLS);
  shown = Math.max(PAGE, +pageState.get("n") || 0);
  for (const k of Object.keys(pick)) chipGroup(document.getElementById(`f-${k}`), rows[k], pick[k], "", render);
  document.getElementById("groups").open = pick.group.size > 0 || innerWidth > 800;
  document.getElementById("extra").open = ["event", "form", "equip", "gender"].some(k => pick[k].size);

  search = pageSearch("q", null, render);
  for (const id of ["series", "sort", "every"]) document.getElementById(id).addEventListener("input", () => render());
  document.getElementById("more").onclick = () => { shown += PAGE; render(true); };
  document.getElementById("clear").onclick = () => { location.href = "index.html"; };
  render(true);
  keepScroll();
})();
