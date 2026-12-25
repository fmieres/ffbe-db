const AIL = ["Poison", "Blind", "Sleep", "Silence", "Paralysis", "Confusion", "Disease", "Petrify"];

/* Description with the full effects folded under it, or the effects themselves when the game gives no short description */
const describe = s => {
  const d = description(s), eff = `<div class="eff">${effectsHTML(s.effects)}</div>`;
  return (d.text ? `<div class="desc">${esc(d.text)}</div>` : "") + (d.vague ? eff : `<details><summary>details</summary>${eff}</details>`);
};

/* ---- multi-cast toggle: light up the skills a multi-cast can use, dim all the others ---- */
function multisIn(effects, out = []) {                  // the multi-casts a skill is or unlocks
  for (const e of effects || []) {
    if (e.multi) out.push(e.multi);
    for (const c of e.casts || []) multisIn(c.effects, out);
  }
  return out;
}
const multis = new Map();                               // multi-cast id -> rule + {usable: ids of this unit's skills, others: names not on the page}
const skillIds = s => [s.id, ...(s.enhancements || []).map(e => e.id)];
const multisOf = s => [...new Map([s, ...(s.enhancements || [])].flatMap(x => multisIn(x.effects)).map(m => [m.id, m])).values()];

function indexMultis(u) {
  multis.clear();
  const add = m => {
    if (multis.has(m.id)) return;
    const plus = new Set(m.plus.map(x => x.id)), minus = new Set(m.minus.map(x => x.id));
    const usable = u.skills.filter(s => {
      const ids = skillIds(s);
      if (s.passive || ids.some(i => minus.has(i))) return false;
      return ids.some(i => plus.has(i)) || m.cats.includes(s.kind === "magic" ? s.magic_school : "Ability");
    });
    const here = new Set(u.skills.flatMap(s => [s.name, ...(s.enhancements || []).map(e => e.name)]));
    multis.set(m.id, { ...m, usable: new Set(usable.map(s => s.id)), others: uniqueNames(m.plus).filter(n => !here.has(n)) });
  };
  u.skills.flatMap(multisOf).forEach(add);
  (u.lbs || []).forEach(b => multisIn(b.effects).forEach(add));
}

/* ---- limit burst; some units have several versions of it, mostly one per element: buttons switch between them ---- */
let lbPick = null;                                                    // label of the version last picked, kept when the form changes

function lbHTML(lbs) {
  if (!lbs.length) return "";
  const byElement = lbs.some(b => b.elements.length);
  const labels = lbs.map((b, i) => byElement ? b.elements.join(" / ") || "No element" : `Version ${i + 1}`);
  const at = Math.max(0, labels.indexOf(lbPick));
  const body = b => `
      <div class="withicon">${skillIcon(b.icon, "mid")}<b style="font-size:15px">${esc(b.name)}</b> <span class="muted">· ${b.cost_min ?? "?"}${b.cost_max !== b.cost_min ? `→${b.cost_max}` : ""} crystals · max level ${b.levels}</span></div>${multiButtons(multisIn(b.effects), b.name)}
      <div style="margin:6px 0">${esc(b.description).replace(/&lt;br&gt;|<br>|\n/g, "<br>")}</div>
      <table><thead><tr><th>Target</th><th>Level 1</th><th>Max level</th></tr></thead><tbody>
      ${b.effects.map(e => `<tr><td class="muted" style="width:110px">${esc(e.target || "")}</td><td class="eff">${effectText(e.text)}</td><td class="eff">${effectText(e.text_max || e.text)}${multiHTML(e.multi)}${castsHTML(e)}</td></tr>`).join("")}
      </tbody></table>`;
  return `<h2>Limit Burst</h2><div class="panel">${lbs.length > 1
    ? `<div class="chips lbpick" role="group" aria-label="Limit burst version">${labels.map((l, i) => `<button class="chip${i === at ? " on" : ""}" data-lb="${i}" aria-pressed="${i === at}">${esc(l)}</button>`).join("")}</div>` : ""}
      ${lbs.map((b, i) => `<div class="lbver"${i === at ? "" : " hidden"}>${body(b)}</div>`).join("")}</div>`;
}

document.addEventListener("click", e => {
  const btn = e.target.closest("[data-lb]");
  if (!btn) return;
  lbPick = btn.textContent;
  const panel = btn.closest(".panel");
  panel.querySelectorAll("[data-lb]").forEach(b => { b.classList.toggle("on", b === btn); b.setAttribute("aria-pressed", b === btn); });
  panel.querySelectorAll(".lbver").forEach((d, i) => { d.hidden = i !== +btn.dataset.lb; });
});

function multiButtons(list, ownName) {
  return list.map(m => {
    const r = multis.get(m.id), label = m.name && m.name !== ownName ? `${m.name} ×${m.times}` : `×${m.times}`;
    return r.usable.size
      ? `<button class="chip multi" data-multi="${esc(m.id)}" aria-pressed="false" title="Highlight the skills it can use">${esc(label)} · show usable</button>`
      : `<div class="muted nomulti">${esc(label)} · none of this unit's own skills</div>`;
  }).join("");
}

function setupMultis() {
  let unitId = null;
  const bar = document.createElement("div");
  bar.className = "multibar";
  bar.hidden = true;
  document.body.append(bar);
  let on = null;
  const show = id => {
    on = multis.get(id)?.usable.size ? id : null;
    const m = multis.get(on);
    document.body.classList.toggle("multi-on", !!m);
    document.querySelectorAll("tr[data-skill]").forEach(tr => {
      tr.classList.toggle("usable", !!m && m.usable.has(tr.dataset.skill));
      tr.classList.toggle("source", !!m && !!tr.querySelector(`[data-multi="${on}"]`));
    });
    document.querySelectorAll("[data-multi]").forEach(b => {
      b.classList.toggle("on", b.dataset.multi === on);
      b.setAttribute("aria-pressed", b.dataset.multi === on);
    });
    bar.hidden = !m;
    if (m) bar.innerHTML = `<div><b>${esc(m.name)}</b> · ${m.times} per turn${m.once ? ", each skill once" : ""} · <b>${m.usable.size}</b> usable here` +
      `${m.others.length ? `<div class="muted">Also, when unlocked: ${m.others.map(esc).join(", ")}</div>` : ""}</div>
      <button class="chip" data-act="first">Go to skills</button><button class="chip" data-act="clear">Clear</button>`;
    pageState.save({ id: unitId, multi: on });
  };
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-multi]");
    if (b) show(b.dataset.multi === on ? null : b.dataset.multi);
  });
  bar.addEventListener("click", e => {
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "clear") show(null);
    if (act === "first") document.querySelector("tr.usable")?.scrollIntoView({ behavior: "smooth", block: "center" });
  });
  addEventListener("keydown", e => { if (e.key === "Escape" && on) show(null); });
  return {
    // after a (re)draw: keep the same multi-cast lit if this form has it too
    refresh(id, wanted = on) { unitId = id; show(multis.has(wanted) ? wanted : null); },
  };
}

/* Compact unit bar: slides down under the site header once the unit's name, form and sprite have all scrolled away */
function setupUnitBar() {
  const bar = document.createElement("div");
  bar.className = "unitbar";
  bar.setAttribute("aria-hidden", "true");
  const form = f => `<span class="formtag ${isShift(f.label) ? "bs" : f.label.startsWith("NV") ? "nv" : ""}">${esc(f.label)}</span>`;
  const fill = u => bar.innerHTML = `<img src="sprites/${spriteId(u.id)}.webp" alt="" onerror="this.remove()">
    <div class="ub-name"><b>${esc(u.name)}</b>${form({ label: u.form })}</div>
    ${u.forms.length > 1 ? `<div class="ub-forms">${u.forms.map(f => `<a href="unit.html?id=${f.id}" tabindex="-1"${f.id === u.id ? ` class="on" aria-current="page"` : ""}>${esc(f.label.replace("Brave Shift", "BS"))}</a>`).join("")}</div>` : ""}
    <button class="ub-top" title="Back to top" tabindex="-1">↑</button>`;
  document.body.append(bar);
  bar.addEventListener("click", e => { if (e.target.closest(".ub-top")) scrollTo({ top: 0, behavior: "smooth" }); });

  const header = document.querySelector("header.top");
  const place = () => { bar.style.top = `${header.getBoundingClientRect().height}px`; };
  place();
  addEventListener("resize", place);
  const seen = new Set();
  let shown = false;
  const io = new IntersectionObserver(entries => {
    for (const e of entries) e.isIntersecting ? seen.add(e.target) : seen.delete(e.target);
    shown = seen.size === 0 && scrollY > 0;
    bar.classList.toggle("show", shown);
    bar.setAttribute("aria-hidden", String(!shown));
    bar.querySelectorAll("a, button").forEach(x => x.tabIndex = shown ? 0 : -1);
  }, { rootMargin: `-${header.getBoundingClientRect().height}px 0px 0px 0px` });
  return {
    update(u) {
      fill(u);
      io.disconnect();
      seen.clear();
      // the parts that identify the unit: name + form buttons, and the sprite
      [document.querySelector(".hero h1"), document.querySelector(".hero .forms"), document.querySelector(".sprite-box")]
        .filter(Boolean).forEach(el => io.observe(el));
    },
    // bottom edge of what covers the page: the site header, plus this bar while it shows
    coverBottom: () => header.getBoundingClientRect().bottom + (shown ? bar.getBoundingClientRect().height : 0),
  };
}

function badges(s) {
  if (s.passive) return `<span class="badge passive">Passive</span>`;
  if (s.kind === "magic") return `<span class="badge magic">${esc(s.magic_school || "")} Magic</span>`;
  return `<span class="badge active">Active</span>`;
}

function skillRow(s) {
  const lv = s.nv_ex_level ? `<span class="badge ex">EX ${s.nv_ex_level}</span>` : `Lv ${s.level ?? "?"}`;
  const info = [!s.passive && s.attack_type && s.attack_type !== "None" ? s.attack_type : "", s.elements?.length ? s.elements.join("/") : "",
    s.hits ? `${s.hits} hit${s.hits > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ");
  const enh = (s.enhancements || []).map((e, i) => `<div class="enh">
      <span class="stage">+${i + 1}</span> <b><a class="withicon" href="skill.html?id=${e.id}">${skillIcon(e.icon, "small")}<span>${esc(e.name)}</span></a></b>${e.cost?.gil ? ` <span class="muted">· ${e.cost.gil.toLocaleString()} gil</span>` : ""}
      ${describe(e)}
    </div>`).join("");
  return `<tr data-skill="${esc(s.id)}">
    <td class="lv">${lv}</td>
    <td class="name"><a class="withicon" href="skill.html?id=${s.id}">${skillIcon(s.icon)}<span>${esc(s.name)}</span></a>${badges(s)}${info ? `<div class="muted" style="font-weight:400;font-size:12px">${esc(info)}</div>` : ""}${multiButtons(multisOf(s), s.name)}</td>
    <td>
      ${describe(s)}
      ${enh}
    </td>
    <td class="mp num">${s.passive ? "" : s.mp}</td>
  </tr>`;
}

function resists(obj, names) {
  return `<div class="res">${names.map(n => {
    const v = obj?.[n] ?? 0;
    return `<div>${esc(n)} <b class="${v > 0 ? "pos" : v < 0 ? "neg" : ""}">${v}%</b></div>`;
  }).join("")}</div>`;
}

function draw(u, tags) {
  const page = document.getElementById("page");
  document.title = `${u.name} · FFBE JP Offline DB`;

  const stats = ["hp", "mp", "atk", "def", "mag", "spr"];
  const statRows = stats.map(k => {
    const s = u.stats[k] || {};
    return `<tr><td>${k.toUpperCase()}</td><td class="num">${s.min ?? ""}</td><td class="num">${s.max ?? ""}</td><td class="num">${s.pot ? "+" + s.pot : ""}</td><td class="num">${s.extra ? "+" + s.extra : ""}</td></tr>`;
  }).join("");

  indexMultis(u);
  const learned = u.skills.filter(s => !s.nv_ex_level);
  const ex = u.skills.filter(s => s.nv_ex_level);
  const actives = learned.filter(s => !s.passive && s.kind !== "magic");
  const passives = learned.filter(s => s.passive);
  const magic = learned.filter(s => s.kind === "magic");
  const table = (list, title) => list.length ? `<h2>${title}</h2><div class="panel" style="padding:0"><table class="skills">
      <thead><tr><th>Learn</th><th>Name</th><th>Effect</th><th class="num">MP</th></tr></thead>
      <tbody>${list.map(skillRow).join("")}</tbody></table></div>` : "";

  const trig = u.triggers.length ? `<h2>Automatic enemy debuffs</h2><div class="panel highlight">${u.triggers.map(r =>
    `<div class="source"><div class="head">${r.triggers.map(t => `<span class="trig">${esc(t)}${t === "Every turn" && r.rate != null ? ` ${r.rate}%` : ""}</span>`).join("")}
      <b>${esc(r.passive)}</b>${r.stage !== "base" ? ` <span class="badge ex">${esc(r.stage)}</span>` : ""}${r.ability !== r.passive ? ` → ${esc(r.ability)}` : ""}</div>
      <div class="tags">${debuffTags(r.debuffs)}</div></div>`).join("")}</div>` : "";

  const lb = lbHTML(u.lbs || []);

  const tagRows = list => TAG_GROUPS.map(g => [g, list.filter(t => tags.get(t)?.group === g)]).filter(([, ts]) => ts.length)
    .map(([g, ts]) => `<div><span class="label">${esc(g)}</span>${ts.map(t => tagLink(tags, t)).join("")}</div>`).join("");
  const ft = u.family_tags;
  const tagsBox = `<h2>Tags</h2><div class="panel tagbox">${u.tags.length ? tagRows(u.tags)
      : ft ? `<p class="muted" style="margin:0 0 8px">The game gives this form no tags, so leader skills don't boost it.
          Its <a href="unit.html?id=${esc(ft.id)}">${esc(ft.form)} form</a> has:</p><div class="faded">${tagRows(ft.tags)}</div>`
      : `<p class="muted" style="margin:0">The game gives this unit no tags, so no leader skill boosts it.</p>`}
      ${u.tags.length ? `<p class="muted" style="margin:8px 0 0;font-size:12px"><a href="leaders.html?for=${esc(u.id)}">Leader skills that boost this unit →</a></p>` : ""}</div>`;
  const leader = u.leader ? `<h2>Leader skill</h2><div class="panel">
      <div class="withicon">${skillIcon(u.leader.icon, "mid")}<b style="font-size:15px">${esc(u.leader.name)}</b></div>
      <div class="lslines">${leaderLinesHTML(tags, u.leader, l => whoMatches(l.who, new Set(u.tags)))}</div>
      <p class="muted" style="margin:8px 0 0;font-size:12px">Boosts party members with these tags, as % of their base stats, while this unit leads.${u.leader.shared ? " The game gives one tag list for every line." : ""} Highlighted: lines that boost this unit too.</p>
    </div>` : "";

  /* TMR / STMR: a link to the item page, with its hover card */
  const tm = t => {
    if (!t) return "—";
    const key = (t.type === "materia" ? "m" : "e") + t.id;
    return `<a href="item.html?id=${key}" data-card="item:${key}">${esc(t.name || t.id)}</a> <span class="muted">(${esc(t.type)})</span>`;
  };
  const cardsOf = UNIT_CARDS[u.id] || [];
  const vc = cardsOf.length ? `<div>Vision card</div><div>${[...new Map(cardsOf.map(c => [c.id, c])).values()].map(c =>
      `<a href="card.html?id=${c.id}" data-card="vc:${c.id}">${esc(c.name)}</a> <span class="muted">(NV EX rank ${c.rank})</span>`).join("<br>")}</div>` : "";

  page.innerHTML = `
    <div class="hero">
      <div>
        <h1>${esc(u.name)}</h1>
        <div class="stars">${"★".repeat(Math.min(u.rarity || 0, 7))}</div>
        <div class="forms">${u.forms.map(f => `<a href="unit.html?id=${f.id}" class="${f.id === u.id ? "on" : ""}">${esc(f.label)}</a>`).join("")}</div>
        ${u.lore ? `<div class="lore">${esc(u.lore).replace(/&lt;br&gt;/g, " ")}</div>` : ""}
      </div>
      <div class="sprite-box">
        <img class="sprite" src="sprites/${spriteId(u.id)}.webp" alt="${esc(u.name)} idle sprite"
             onload="this.style.width=(this.naturalWidth*2)+'px'" onerror="this.parentNode.classList.add('none')">
        <div class="muted">ID ${esc(u.id)} · Max level ${u.max_level ?? "?"}</div>
        <a class="libmore" href="library.html?id=${esc(u.id)}">Poses, story and lines →</a>
      </div>
    </div>
    ${trig}
    <div class="grid2">
      <div><h2>Stats</h2><div class="panel" style="padding:0"><table>
        <thead><tr><th>Stat</th><th class="num">Base</th><th class="num">Max</th><th class="num">Pots</th><th class="num">Extra</th></tr></thead>
        <tbody>${statRows}</tbody></table></div></div>
      <div><h2>Info</h2><div class="panel kv">
        <div>Equipment</div><div>${esc(u.equips.join(", "))}</div>
        <div>TMR</div><div>${tm(u.tmr)}</div>
        <div>STMR</div><div>${tm(u.stmr)}</div>
        ${vc}
      </div>
      <h2>Element resistance</h2>${resists(u.element_resist, ELEMENTS)}
      <h2>Ailment resistance</h2>${resists(u.ailment_resist, AIL)}</div>
    </div>
    ${leader}
    ${tagsBox}
    ${lb}
    ${table(actives, "Abilities")}
    ${table(magic, "Magic")}
    ${table(passives, "Passives")}
    ${table(ex, "NV EX rank skills")}
  `;
}


/* ---- switching forms in place (NV <-> Brave Shift ...) without a reload, keeping the reader's place ----
   The place is the first skill row or section heading at the top of the screen, with its distance from the top.
   After the other form is drawn, the same skill (by name) is put back at that height; when the other form doesn't have it,
   its section is; when that section is missing too, the nearest one before it. */
const SECTION_ORDER = ["Automatic enemy debuffs", "Stats", "Info", "Element resistance", "Ailment resistance", "Leader skill", "Tags",
  "Limit Burst", "Abilities", "Magic", "Passives", "NV EX rank skills"];
const sectionOf = el => [...document.querySelectorAll("#page h2")]
  .filter(h => h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).pop()?.textContent.trim() ?? null;
const rowName = tr => tr.querySelector("td.name a span")?.textContent.trim();

function capturePlace(top) {
  if (scrollY < 5) return null;                                       // at the top: stay at the top
  const cands = [...document.querySelectorAll("#page h2, tr[data-skill]")];
  const el = cands.find(x => x.getBoundingClientRect().bottom > top + 8);
  if (!el) return null;
  const offset = el.getBoundingClientRect().top;
  return el.tagName === "TR" ? { row: rowName(el), section: sectionOf(el), offset } : { section: el.textContent.trim(), offset };
}

function findPlace(place) {
  const heads = [...document.querySelectorAll("#page h2")];
  const head = name => heads.find(h => h.textContent.trim() === name);
  if (place.row) {
    const rows = [...document.querySelectorAll("tr[data-skill]")].filter(tr => rowName(tr) === place.row);
    const hit = rows.find(tr => sectionOf(tr) === place.section) || rows[0];
    if (hit) return hit;
  }
  if (head(place.section)) return head(place.section);
  const i = SECTION_ORDER.indexOf(place.section);
  for (let j = i - 1; j >= 0; j--) if (head(SECTION_ORDER[j])) return head(SECTION_ORDER[j]);
  return null;
}

function restorePlace(place) {
  if (!place) { scrollTo(0, 0); return; }
  const go = () => {
    const el = findPlace(place);
    if (el) scrollTo(0, scrollY + el.getBoundingClientRect().top - place.offset);
  };
  go();
  // pictures that finish loading can still move things: hold the place until they are in or the reader scrolls
  let moved = false;
  const stop = () => { moved = true; };
  for (const ev of ["wheel", "touchstart", "keydown"]) addEventListener(ev, stop, { once: true, passive: true });
  const again = e => { if (!moved && e.target.tagName === "IMG") go(); };
  document.addEventListener("load", again, true);
  setTimeout(() => { moved = true; document.removeEventListener("load", again, true); }, 2500);
}

let UNIT_CARDS = {};                                   // unit page -> vision cards its unit gives (tools/build_cards.py)

(async () => {
  const page = document.getElementById("page");
  const cache = new Map();
  const load = id => cache.get(id) ?? cache.set(id, getJSON(`data/unit/${id}.bin`)).get(id);
  let tags, u;
  try { [u, tags, UNIT_CARDS] = await Promise.all([load(pageState.get("id")), allTags(), getJSON("data/unit_cards.json").catch(() => ({}))]); }
  catch { page.innerHTML = `<p>Unit ${esc(pageState.get("id"))} not found.</p>`; return; }
  const multiCtl = setupMultis(), unitBar = setupUnitBar();

  const render = (unit, multi) => {
    u = unit;
    indexMultis(u);
    draw(u, tags);
    unitBar.update(u);
    multiCtl.refresh(u.id, multi);
    u.forms.forEach(f => f.id !== u.id && load(f.id));              // the other form is ready before it is asked for
  };
  render(u, pageState.get("multi"));
  keepScroll();

  async function switchTo(id, push) {
    const place = capturePlace(unitBar.coverBottom());
    let next;
    try { next = await load(id); } catch { location.href = `unit.html?id=${encodeURIComponent(id)}`; return; }
    const multi = new URLSearchParams(location.search).get("multi");
    if (push) history.pushState(null, "", `unit.html?id=${encodeURIComponent(id)}${multi ? `&multi=${encodeURIComponent(multi)}` : ""}`);
    pageState.params = new URLSearchParams(location.search);
    render(next, multi);
    restorePlace(place);
  }

  // links to another form of this unit (the form buttons, the unit bar) switch in place
  document.addEventListener("click", e => {
    const a = e.target.closest("a[href^='unit.html?id=']");
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    const id = new URL(a.href).searchParams.get("id");
    if (id === u.id || !u.forms.some(f => f.id === id)) return;
    e.preventDefault();
    switchTo(id, true);
  });
  // Back / Forward between forms
  addEventListener("popstate", () => {
    const id = new URLSearchParams(location.search).get("id");
    if (id && id !== u.id) switchTo(id, false);
  });
})();
