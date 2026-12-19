/* One vision card: picture, stats from Lv 1 to max, abilities by the level they unlock, requirement and the units that meet it,
   where to get it, lore. */
const STAT_ROWS = [["hp", "HP"], ["mp", "MP"], ["atk", "ATK"], ["def", "DEF"], ["mag", "MAG"], ["spr", "SPR"]];

/* unit_traits.json rows: [id, family, gender, roles, series, rarity, tags, equips]; a requirement key is "<kind>:<value>"
   (tools/build_cards.py REQ_KINDS). A condition is met when every group has a key the unit meets. */
const TRAIT_TEST = {
  unit: (t, v) => t[0] === v, gender: (t, v) => t[2] === v, role: (t, v) => t[3].split(",").includes(v),
  series: (t, v) => t[4] === v, rarity: (t, v) => t[5] === v, tag: (t, v) => t[6].split(",").includes(v),
  weapon: (t, v) => t[7].split(",").includes(v),                 // can equip: the game checks what is equipped in battle
};
const meets = (t, rules) => rules.every(g => g.some(k => { const i = k.indexOf(":"); return TRAIT_TEST[k.slice(0, i)]?.(t, k.slice(i + 1)); }));
const formRank = u => (u.rarity || 0) * 10 + (u.form === "NV" ? 3 : u.form === "Brave Shift" ? 2 : 1);
const SHOW_FIRST = 30;
const condKey = cond => JSON.stringify(cond.rules);

/* who meets each distinct requirement on the card: one entry per unit family (its best matching form) */
function whoCan(c, traits, units) {
  const out = new Map();
  // the families of the units that give this card: they go first in each list, highlighted
  const givers = new Set(c.rewards.map(r => r.unit));
  const giverFams = new Set(traits.filter(t => givers.has(t[0])).map(t => t[1]));
  for (const l of c.levels) for (const a of l.abilities) {
    if (!a.cond?.rules) continue;
    const key = condKey(a.cond);
    if (!out.has(key)) {
      const fams = new Map();
      for (const t of traits) {
        const u = units.get(t[0]);
        if (!u || !meets(t, a.cond.rules)) continue;
        const f = fams.get(t[1]);
        if (!f) fams.set(t[1], { best: u, forms: 1, giver: giverFams.has(t[1]) });
        else { f.forms++; if (formRank(u) > formRank(f.best)) f.best = u; }
      }
      out.set(key, { cond: a.cond, abilities: [], fams: [...fams.values()].sort((x, y) => (y.giver - x.giver) || x.best.name.localeCompare(y.best.name)),
        weapon: a.cond.rules.flat().some(k => k.startsWith("weapon:")), idx: out.size });
    }
    const w = out.get(key);
    if (!w.abilities.includes(a.name)) w.abilities.push(a.name);
  }
  return out;
}

function usersHTML(who) {
  if (!who.size) return "";
  return `<h2>Units that can use them</h2>
    <p class="muted">Every unit form that meets each requirement, one per unit (its highest form that does). Click a unit to open it.${[...who.values()].some(w => w.fams.some(f => f.giver)) ? ` <span class="vcgiverkey">Highlighted</span>: the units that give this card.` : ""}</p>` +
    [...who.values()].map(w => {
      const chip = f => `<a class="mini${f.giver ? " giver" : ""}" href="unit.html?id=${f.best.id}"${f.giver ? ` title="Gives this card"` : ""}><img loading="lazy" src="sprites/thumb/${f.best.id}.png" alt="" onerror="this.remove()">
        <span>${esc(f.best.name)} <em>${esc(f.best.form)}</em>${f.forms > 1 ? ` <small class="muted">+${f.forms - 1}</small>` : ""}</span></a>`;
      return `<div class="vcwho" id="who-${w.idx}">
        <h3>${esc(w.cond.text.replace(/^(Requirement|Activation condition):\s*/i, ""))} <span class="muted">· ${w.fams.length} units</span></h3>
        <div class="muted small">For: ${w.abilities.map(esc).join(" · ")}${w.weapon ? " · counts the units that can equip it; it must be equipped in battle" : ""}</div>
        <div class="vcwholist">${w.fams.slice(0, SHOW_FIRST).map(chip).join("")}<span class="vcwhomore" hidden>${w.fams.slice(SHOW_FIRST).map(chip).join("")}</span></div>
        ${w.fams.length > SHOW_FIRST ? `<button class="chip vcwhobtn">Show all ${w.fams.length}</button>` : ""}
        ${!w.fams.length ? `<p class="muted">No unit in this database meets it.</p>` : ""}
      </div>`;
    }).join("");
}

function condHTML(cond, tags, units, who) {
  if (!cond) return "";
  const links = [...cond.tags.map(t => tagLink(tags, t)),
    ...cond.units.map(u => units.get(u)).filter(Boolean).map(u => `<a class="tag" href="unit.html?id=${u.id}">${esc(u.name)} <em>${esc(u.form)}</em></a>`)];
  const more = (cond.reqs || []).filter(r => !r.k.startsWith("unit:") && !r.k.startsWith("other:"))
    .map(r => `<a href="cards.html?req=${encodeURIComponent(r.k)}">${esc(r.l.replace(/^[^:]+: /, ""))}</a>`);
  return `<div class="vcreq"><span class="badge req">Requirement</span> ${esc(cond.text.replace(/^(Requirement|Activation condition):\s*/i, ""))}
    ${links.length ? `<div class="vcreqlinks">${links.join("")}</div>` : ""}
    ${more.length ? `<div class="muted small">Other cards for: ${more.join(" · ")}</div>` : ""}
    ${cond.rules && who?.has(condKey(cond)) ? `<div class="small"><a href="#who-${who.get(condKey(cond)).idx}">${who.get(condKey(cond)).fams.length} units can use it ↓</a></div>` : ""}</div>`;
}

function abilityHTML(a, tags, units, who) {
  return `<div class="vcab">
    <div class="withicon">${skillIcon(a.icon)}<a href="skill.html?id=${a.id}"><b>${esc(a.name)}</b></a></div>
    <div class="effects">${a.effects.map(e => `<div class="ef">${effectText(e)}</div>`).join("")}</div>
    ${condHTML(a.cond, tags, units, who)}
  </div>`;
}

(async () => {
  const id = new URLSearchParams(location.search).get("id");
  const [cards, tags, unitList] = await Promise.all([getJSON("data/cards.json"), allTags(), allUnits()]);
  const units = new Map(unitList.map(u => [u.id, u]));
  const c = cards.find(x => x.id === id);
  const page = document.getElementById("page");
  if (!c) { page.innerHTML = `<p class="muted">No vision card with id ${esc(id)}. <a href="cards.html">All vision cards →</a></p>`; return; }
  document.title = `${c.name} · Vision card · FFBE JP Offline DB`;
  const i = cards.indexOf(c), prev = cards[i - 1], next = cards[i + 1];
  const statRows = STAT_ROWS.filter(([k]) => c.stats[k]);
  const needs = c.levels.some(l => l.abilities.some(a => a.cond?.rules));
  const who = needs ? whoCan(c, await getJSON("data/unit_traits.json"), units) : new Map();
  page.innerHTML = `
    <p class="crumbs"><a href="cards.html">All vision cards</a> ·
      ${prev ? `<a href="card.html?id=${prev.id}">‹ No. ${prev.no}</a>` : ""} ${next ? `<a href="card.html?id=${next.id}">No. ${next.no} ›</a>` : ""}</p>
    <div class="vchero">
      <div class="vcartbox">
        ${c.art ? `<img class="vcart${c.art === "icon" ? " icon" : ""}" id="vcart" src="cards/${c.id}.png" alt="">` : `<div class="vcart none">No picture yet</div>`}
        ${c.anim ? `<button class="chip" id="vcanim">▶ Animation</button>` : ""}
      </div>
      <div>
        <h1>${esc(c.name)}</h1>
        <p class="muted">${esc(c.series)} · Album No. ${c.no} · Max level ${c.max_level}</p>
        ${statRows.length ? `<table class="vcstat"><thead><tr><th></th><th class="num">Lv 1</th>${c.max_level > 1 ? `<th class="num">Lv ${c.max_level}</th>` : ""}</tr></thead><tbody>
          ${statRows.map(([k, label]) => `<tr><td>${label}</td><td class="num">+${c.stats[k][0].toLocaleString()}</td>${c.max_level > 1 ? `<td class="num"><b>+${c.stats[k][1].toLocaleString()}</b></td>` : ""}</tr>`).join("")}
        </tbody></table>` : `<p class="muted">This card adds no stats.</p>`}
        ${c.rewards.length ? `<div class="vcget"><span class="label">How to get</span>${c.rewards.map(r => { const u = units.get(r.unit); return `<a class="mini" href="unit.html?id=${r.unit}">
          <img loading="lazy" src="sprites/thumb/${r.unit}.png" alt="" onerror="this.remove()"><span>${esc(r.name)} <em>${esc(u?.form || "")}</em></span></a>`; }).join("")}
          <div class="muted" style="font-size:12px">Reward for raising the unit to NV EX rank ${c.rewards[0].rank}.</div></div>` : ""}
      </div>
    </div>
    <h2>Abilities</h2>
    ${c.levels.map(l => `<div class="vclevel"><div class="vclv">${c.max_level > 1 ? `Lv ${l.level}` : "Lv 1"}</div>
      <div class="vcabs">${l.abilities.map(a => abilityHTML(a, tags, units, who)).join("")}</div></div>`).join("")}
    ${usersHTML(who)}
    ${c.lore ? `<h2>Story</h2><p class="lore">${esc(c.lore).replace(/\n/g, "<br>")}</p>` : ""}
    ${c.song ? `<p class="muted" id="vcsong">Song: ${esc(c.song.replace(/^♪/, ""))}</p>` : ""}`;
  for (const b of page.querySelectorAll(".vcwhobtn")) b.onclick = () => {
    const more = b.parentElement.querySelector(".vcwhomore"), open = more.hidden;
    more.hidden = !open;
    b.textContent = open ? "Show fewer" : `Show all ${b.parentElement.querySelectorAll(".vcwholist .mini").length}`;
  };
  // songs play only on this PC or the home network: they live in music/, outside the published folder (serve.py)
  if (/^(localhost|127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname))
    fetch("music/index.json").then(r => r.ok ? r.json() : {}).then(m => {
      if (m[c.id]) document.getElementById("vcsong")?.insertAdjacentHTML("afterend", `<audio controls preload="none" src="music/${esc(m[c.id])}"></audio>`);
    }).catch(() => {});
  const btn = document.getElementById("vcanim");
  if (btn) btn.onclick = () => {                     // the animation is the scene alone: the game adds the frame and background
    const img = document.getElementById("vcart"), on = btn.classList.toggle("on");
    img.src = on ? `cards/anim/${c.id}.webp` : `cards/${c.id}.png`;
    img.classList.toggle("scene", on);
    btn.textContent = on ? "■ Card" : "▶ Animation";
  };
})();
