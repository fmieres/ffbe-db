function howLearned(r) {
  if (r.stage) return `<span class="badge ex">Enhancement +${r.stage}</span>`;
  if (r.nv_ex) return `<span class="badge ex">EX rank ${r.nv_ex}</span>`;
  return (r.rarity ? `<span class="badge active">at ★${r.rarity}</span> ` : "") + `Lv ${r.level}`;
}

function unitsTab(s, starterOnly) {
  const rows = s.units.filter(r => !starterOnly || r.starter);
  if (!s.units.length) return `<p class="muted">No JP unit learns this skill.</p>`;
  return `<label class="check" style="margin:0 0 10px"><input type="checkbox" id="starter"${starterOnly ? " checked" : ""}>
      Only units that have it at Lv 1 (no levelling or awakening)</label>
    <table class="learners"><thead><tr><th></th><th>Unit</th><th>Form</th><th>Learned</th></tr></thead><tbody>
    ${rows.map(r => `<tr>
      <td class="thumbcell"><img loading="lazy" src="sprites/thumb/${r.unit}.png" alt="" onerror="this.remove()"></td>
      <td><a href="unit.html?id=${r.unit}">${esc(r.name)}</a></td>
      <td class="muted">${esc(r.form)}</td>
      <td>${r.starter ? `<span class="badge passive">Lv 1</span>` : howLearned(r)}</td>
    </tr>`).join("") || `<tr><td colspan="4" class="muted">No unit has it at Lv 1.</td></tr>`}
    </tbody></table>`;
}

function summonsTab(s) {
  if (!s.summons.length) return `<p class="muted">No summon teaches this skill.</p>`;
  return `<table class="learners"><thead><tr><th>Summon</th><th>Summon ★</th><th class="num">SP cost</th></tr></thead><tbody>
    ${s.summons.map(t => `<tr><td><b>${esc(t.name)}</b></td><td>${"★".repeat(t.star)}</td><td class="num">${t.sp}</td></tr>`).join("")}
    </tbody></table>
    <p class="muted" style="font-size:12px">Learned from the summon's board: open the piece with SP once the summon reaches that ★. Any unit the summon is equipped to can use it.</p>`;
}

/* where an item comes from: one line per source, with a coloured tag (Vortex sources get their own tag for a vortex page later) */
function sourceLine(x) {
  const unit = x.unit ? `<a href="unit.html?id=${x.unit}">${esc(x.name)}</a> <span class="muted">${esc(x.form)}</span>` : "";
  const path = (...p) => p.filter(Boolean).map(esc).join(" › ");
  const tag = (cls, label) => `<span class="src ${cls}">${esc(label)}</span>`;
  switch (x.type) {
    case "TMR": return `${tag("tmr", "TMR")} ${unit}`;
    case "STMR": return `${tag("tmr", "STMR")} ${unit}`;
    case "NV EX rank": return `${tag("tmr", `NV EX rank ${x.rank}`)} ${unit}`;
    case "Vortex":
      if (x.event_id) return `${tag("vortex", "Vortex")} ${x.area ? esc(x.area) : `Event <span class="muted">#${esc(x.event_id)}</span>`} · <span class="muted">${esc(x.how)}</span>`;
      return `${tag("vortex", "Vortex")} ${path(x.area, x.dungeon !== x.area ? x.dungeon : "", x.mission !== x.dungeon ? x.mission : "")}${x.how ? ` · <span class="muted">${esc(x.how)}</span>` : ""}`;
    case "Story": return `${tag("story", "Story")} ${path(x.world, x.area, x.dungeon, x.mission)} · <span class="muted">${esc(x.how)}</span>`;
    case "Special mission": return `${tag("other", "Special mission")} ${esc(x.mission)}`;
    case "Craft": return `${tag("craft", "Craft")} <span class="muted">recipe:</span> ${esc(x.where || "?")}`;
    case "Shop": return `${tag("shop", "Shop")} ${path(x.town, x.name)}`;
    case "Exchange": return `${tag("shop", "Exchange")} ${path(x.town, x.name)} · <span class="muted">${esc(x.price)}</span>`;
    case "Town quest": return `${tag("story", "Town quest")} ${esc(x.name)}${x.town ? ` <span class="muted">· ${esc(x.town)}</span>` : ""}`;
    case "Chest": return `${tag("story", "Chest")} ${esc(x.town || "Exploration")}`;
    case "Colosseum": return `${tag("other", "Colosseum")}`;
    default: return `${tag("other", x.type)}`;
  }
}

function itemsTab(s) {
  if (!s.items.length) return `<p class="muted">No equipment or materia grants this skill.</p>`;
  return `<table class="learners items"><thead><tr><th>Item</th><th>Where to get it</th></tr></thead><tbody>
    ${s.items.map(i => `<tr>
      <td class="iname"><b>${esc(i.name)}</b><div class="muted">${esc(i.type)}${i.rarity ? ` · ${"★".repeat(Math.min(i.rarity, 10))}` : ""}</div></td>
      <td>${i.sources.length ? i.sources.map(x => `<div class="srcline">${sourceLine(x)}</div>`).join("")
        : `<span class="muted">Not found in the game data (may be a drop or a removed event)</span>`}</td>
    </tr>`).join("")}
    </tbody></table>
    <p class="muted" style="font-size:12px">Equip the item, or socket the materia, and the unit can use the skill.</p>`;
}

(async () => {
  const id = new URLSearchParams(location.search).get("id");
  const page = document.getElementById("page");
  let s;
  try { s = await getJSON(`data/skill/${id}.json`); }
  catch { page.innerHTML = `<p class="muted">Skill not found.</p>`; return; }
  document.title = `${s.name} · FFBE JP Offline DB`;

  const dmg = !s.passive && s.effects.some(e => /damage/i.test(e.text));   // attack type, element and hits only mean something for attacks
  const info = [s.magic_level ? `${s.kind} Lv ${s.magic_level}` : s.kind, !s.passive && s.mp ? `${s.mp} MP` : "",
    dmg && s.attack_type && s.attack_type !== "None" ? `${s.attack_type} damage` : "",
    dmg && s.elements?.length ? s.elements.join("/") : "", dmg && s.hits ? `${s.hits} hit${s.hits > 1 ? "s" : ""}` : ""].filter(Boolean);
  const units = new Set(s.units.map(r => r.unit)).size;
  let tab = s.units.length ? "units" : s.summons.length ? "summons" : s.items.length ? "items" : "units";
  if (["units", "summons", "items"].includes(pageState.get("tab"))) tab = pageState.get("tab");
  let starterOnly = pageState.get("lv1") === "1";

  page.innerHTML = `
    <p class="muted" style="margin:0"><a href="skills.html">← Skills</a></p>
    <h1 class="withicon">${skillIcon(s.icon, "big")}<span>${esc(s.name)}</span></h1>
    <div class="skillinfo">${info.map(x => `<span class="pill">${esc(x)}</span>`).join("")}</div>
    <div class="panel" style="margin-top:12px">
      ${description(s).text ? `<div class="desc">${esc(description(s).text)}</div>` : ""}
      <div class="eff" style="margin-top:8px">${effectsHTML(s.effects)}</div>
    </div>
    ${s.same_name.length ? `<p class="muted">Other skills with this name: ${s.same_name.map((o, i) => `<a href="skill.html?id=${o}">#${i + 1} (id ${o})</a>`).join(" · ")}</p>` : ""}
    <div class="tabs">
      <button class="tab" data-t="units">Units <span class="count">${units}</span></button>
      <button class="tab" data-t="summons">Summons <span class="count">${s.summons.length}</span></button>
      <button class="tab" data-t="items">Items <span class="count">${s.items.length}</span></button>
    </div>
    <div class="panel" id="tabbody"></div>`;

  const draw = () => {
    page.querySelectorAll(".tab").forEach(b => b.classList.toggle("on", b.dataset.t === tab));
    document.getElementById("tabbody").innerHTML = tab === "units" ? unitsTab(s, starterOnly) : tab === "summons" ? summonsTab(s) : itemsTab(s);
    document.getElementById("starter")?.addEventListener("input", e => { starterOnly = e.target.checked; draw(); });
    pageState.save({ id, tab, lv1: starterOnly });
  };
  page.querySelector(".tabs").addEventListener("click", e => {
    const b = e.target.closest(".tab");
    if (b) { tab = b.dataset.t; draw(); }
  });
  draw();
  keepScroll();
})();
