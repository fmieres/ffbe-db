const AILMENTS = ["Poison", "Blind", "Sleep", "Silence", "Paralysis", "Confusion", "Disease", "Petrify", "Stop", "Charm"];
const TRIGGERS = ["Start of battle", "After revive", "Brave Shift", "Every turn"];

const state = { trigger: new Set(), Break: new Set(), Imperil: new Set(), Ailment: new Set(), Other: new Set() };
let rows = [], search;

const URL_KEYS = { trigger: "trig", Break: "brk", Imperil: "imp", Ailment: "ail", Other: "oth" };   // filter set -> URL key
const CONTROLS = ["q", "minv", "sort"];
const chips = (el, values, set, cls) => chipGroup(el, values, set, cls, render);

function matches(r, minv) {
  if (state.trigger.size && !r.triggers.some(t => state.trigger.has(t))) return false;
  if (!search.matches(r.unit_name, r.form, r.unit, r.passive, r.ability)) return false;
  // each kind with picks must be satisfied by some debuff of that kind (picks within a kind: any)
  for (const kind of ["Break", "Imperil", "Ailment", "Other"]) {
    const picks = state[kind];
    if (!picks.size) continue;
    const ok = r.debuffs.some(d => (d.kind === kind || (kind === "Other" && d.kind === "Weapon resist"))
      && (picks.has(d.what) || (kind === "Other" && picks.has(d.kind))) && (d.value == null || d.value >= minv));
    if (!ok) return false;
  }
  if (minv > 0 && !r.debuffs.some(d => d.value != null && d.value >= minv)) return false;
  return true;
}

const best = (r, kind) => Math.max(0, ...r.debuffs.filter(d => d.kind === kind && d.value != null).map(d => d.value));

function render() {
  const minv = +document.getElementById("minv").value || 0;
  const sort = document.getElementById("sort").value;
  const hits = rows.filter(r => matches(r, minv));
  // one card per unit
  const byUnit = new Map();
  for (const r of hits) {
    if (!byUnit.has(r.unit)) byUnit.set(r.unit, []);
    byUnit.get(r.unit).push(r);
  }
  const cards = [...byUnit.values()];
  const score = (rs, kind) => Math.max(...rs.map(r => best(r, kind)));
  cards.sort((a, b) =>
    sort === "name" ? a[0].unit_name.localeCompare(b[0].unit_name)
    : (score(b, sort === "break" ? "Break" : "Imperil") - score(a, sort === "break" ? "Break" : "Imperil")) || a[0].unit_name.localeCompare(b[0].unit_name));

  document.getElementById("summary").textContent = `${cards.length} units · ${hits.length} passives`;
  document.getElementById("results").innerHTML = cards.map(rs => {
    const u = rs[0];
    const sources = rs.map(r => {
      const learn = r.learn ? (r.learn.nv_ex_level ? `EX ${r.learn.nv_ex_level}` : `Lv ${r.learn.level}`) : "Enhancement";
      const stage = r.stage !== "base" ? ` <span class="badge ex">${esc(r.stage)}</span>` : "";
      const trig = r.triggers.map(t => `<span class="trig">${esc(t)}${t === "Every turn" && r.rate != null ? ` ${r.rate}%` : ""}</span>`).join("");
      const ability = r.ability !== r.passive ? ` → ${esc(r.ability)}` : "";
      const detail = r.effects.map(e => `<div><span class="tgt">${esc(e.target)}</span>${effectText(e.text)}</div>`).join("");
      return `<div class="source">
        <div class="head">${trig} <a class="withicon" href="skill.html?id=${r.passive_id}">${skillIcon(r.icon, "small")}<b>${search.mark(r.passive)}</b></a>${stage}${ability} · ${esc(learn)}</div>
        <div class="tags">${debuffTags(r.debuffs)}</div>
        <details><summary>effect text</summary><div class="eff">${detail}</div></details>
      </div>`;
    }).join("");
    return `<div class="card">
      <a class="who" href="unit.html?id=${u.unit}">
        <img class="thumb" loading="lazy" src="sprites/${spriteId(u.unit)}.webp" alt="" onerror="this.remove()">
        <span><span class="uname">${search.mark(u.unit_name)}</span><span class="meta">${esc(u.form)} · ${u.unit}</span></span>
      </a>
      <div>${sources}</div>
    </div>`;
  }).join("") || `<p class="muted">No unit matches these filters.</p>`;
  pageState.save({ ...Object.fromEntries(Object.entries(URL_KEYS).map(([k, u]) => [u, state[k]])), ...controlState(CONTROLS) });
  search.showElsewhere(cards.map(rs => rs[0].unit), "Not in these results:");
}

(async () => {
  rows = await getJSON("data/triggers.json");
  const others = [...new Set(rows.flatMap(r => r.debuffs.filter(d => d.kind === "Other" || d.kind === "Weapon resist").map(d => d.kind === "Weapon resist" ? "Weapon resist" : d.what)))].sort();
  for (const [k, u] of Object.entries(URL_KEYS)) pageState.list(u).forEach(v => state[k].add(v));
  restoreControls(CONTROLS);
  chips(document.getElementById("f-trigger"), TRIGGERS, state.trigger, "");
  chips(document.getElementById("f-break"), STATS, state.Break, "break");
  chips(document.getElementById("f-imperil"), ELEMENTS, state.Imperil, "imperil");
  chips(document.getElementById("f-ailment"), AILMENTS.filter(a => rows.some(r => r.debuffs.some(d => d.what === a))), state.Ailment, "ailment");
  chips(document.getElementById("f-other"), others, state.Other, "");
  search = pageSearch("q", "elsewhere", render);
  for (const id of ["minv", "sort"]) document.getElementById(id).addEventListener("input", render);
  render();
  keepScroll();
})();
