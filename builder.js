/* Gear for each team member: 6 equipment slots, materia, vision card and esper, with the final stats (builder-calc.js).
   Works with team.js, which owns the team; a member's gear is kept in u.kit and in the URL as k0..k4. */
const Builder = (() => {
  const LABEL = ["HP", "MP", "ATK", "DEF", "MAG", "SPR"];
  const GEAR_SLOTS = ["Right hand", "Left hand", "Head", "Body", "Accessory 1", "Accessory 2"];
  const SLOT_KIND = [[1], [1, 2], [3], [4], [5], [5]];              // F_EQUIP_ITEM_MST slot kinds a place takes
  const RACES = ["", "Beast", "Bird", "Aquan", "Demon", "Human", "Machine", "Dragon", "Spirit", "Bug", "Stone", "Plant", "Undead"];
  const AILS = ["Poison", "Blind", "Sleep", "Silence", "Paralysis", "Confusion", "Disease", "Petrify"];
  const SHOWN = 60;
  let D, traits, items, cards, members = [], changed = () => {}, leaderFor = () => null;
  let open = 0, pick = null;                                       // the member shown, the slot being filled
  const fmt = n => n.toLocaleString();

  async function load() {
    if (D) return;
    const [d, t, i, c] = await Promise.all([getJSON("data/builder.json"), getJSON("data/unit_traits.json"),
      getJSON("data/items.json"), getJSON("data/cards.json")]);
    traits = new Map(t.map(r => [r[0], r]));
    items = new Map(i.map(r => [r[0], { key: r[0], name: r[1], type: r[3], icon: r[5], gives: r[7].join(", "), hay: [r[1], r[3], ...r[7], ...r[9]].join(" ") }]));
    cards = new Map(c.map(x => [x.id, x]));
    D = d;
  }

  const fresh = id => { const u = D.units[id]; return { level: u.lv, ex: u.nv ? 3 : 0, over: 0, pots: true, bonus: false,
    gear: Array(6).fill(null), materia: Array(u.m).fill(null), card: null, esper: null }; };
  /* "e1.e2.....~m1...~card~esper~level~ex~over~pots~bonus" */
  const pack = k => [k.gear.map(x => x || "").join("."), k.materia.map(x => x || "").join("."), k.card || "", k.esper || "",
    k.level, k.ex, k.over, +k.pots, +k.bonus].join("~");
  function unpack(text, id) {
    const k = fresh(id), f = (text || "").split("~"), u = D.units[id];
    if (f.length !== 9) return k;
    const int = (v, lo, hi, or) => /^\d+$/.test(v) ? Math.max(lo, Math.min(hi, +v)) : or;
    f[0].split(".").slice(0, 6).forEach((x, i) => { if (SLOT_KIND[i].includes(D.gear[x]?.k)) k.gear[i] = x; });
    f[1].split(".").slice(0, u.m).forEach((x, i) => { if (D.gear[x]?.k === 6) k.materia[i] = x; });
    if (D.cards[f[2]] && u.nv) k.card = f[2];
    if (D.espers.some(e => e.id === f[3])) k.esper = f[3];
    k.level = int(f[4], 1, u.lv, k.level); k.ex = u.nv ? int(f[5], 0, 3, k.ex) : 0; k.over = int(f[6], 0, 10, 0);
    k.pots = f[7] !== "0"; k.bonus = f[8] === "1";
    return k;
  }
  const isFresh = u => pack(u.kit) === pack(fresh(u.id));
  const build = (u, kit = u.kit) => ({ ...kit, unit: u.id, leader: leaderFor(u) });
  const calc = (u, kit) => BuildCalc.stats(D, build(u, kit), traits.get(u.id));

  /* ---- the panel of one member ---- */
  const icon = key => skillIcon(items.get(key)?.icon, "small");
  function slotButton(where, label, key, problem) {
    const it = key && items.get(key), card = where === "card" && key && cards.get(key), esper = where === "esper" && key && D.espers.find(e => e.id === key);
    const name = it?.name || card?.name || esper?.n;
    const pic = it ? icon(key) : card?.art ? `<img class="gvc" src="cards/thumb/${esc(key)}.webp" alt="">` : "";
    const hover = it ? ` data-card="item:${esc(key)}"` : card ? ` data-card="vc:${esc(key)}"` : "";
    return `<div class="gslot${name ? " on" : ""}${problem ? " bad" : ""}">
      <button type="button" data-pick="${where}"${hover}><span class="glabel">${esc(label)}</span>
        <span class="gname">${pic}<span>${name ? esc(name) : "Empty"}</span></span>${problem ? `<span class="gwhy">${esc(problem)}</span>` : ""}</button>
      ${it || card ? `<div class="gfoot">${giversHTML(entry(where, key).w, true)}<a href="${pageOf(where, key)}">${card ? "Card" : "Item"} page</a></div>` : ""}
      ${name ? `<button type="button" class="gx" data-empty="${where}" aria-label="Remove ${esc(name)}">×</button>` : ""}</div>`;
  }
  /* who gives an item or card: small sprites with TMR / STMR / EX rank; links only where a tap can't be meant for the row */
  const entry = (where, key) => where === "card" ? D.cards[key] : where === "esper" ? null : D.gear[key];
  const giversHTML = (w, link) => (w || []).map(([label, id]) => {
    const inner = `<img loading="lazy" src="sprites/thumb/${spriteId(id)}.webp" alt="" onerror="this.remove()"><span class="src tmr">${esc(label)}</span><span>${esc(D.givers[id])}</span>`;
    return link ? `<a class="giver" href="unit.html?id=${esc(id)}">${inner}</a>` : `<span class="giver">${inner}</span>`;
  }).join("");
  const pageOf = (where, key) => where === "esper" ? "" : `${where === "card" ? "card" : "item"}.html?id=${encodeURIComponent(key)}`;
  const field = (label, html) => `<label class="gfield"><span>${label}</span>${html}</label>`;
  const options = (from, to, now, text) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
    .map(n => `<option value="${n}"${n === now ? " selected" : ""}>${text(n)}</option>`).join("");

  function draw() {
    const box = document.getElementById("builder");
    if (!members.length || !D) { box.innerHTML = ""; return; }
    open = Math.min(open, members.length - 1);
    const u = members[open], k = u.kit, d = D.units[u.id], r = calc(u);
    const bad = Object.fromEntries(r.problems.map(p => [p.slot, p.why]));
    const wasted = r.rows.map((x, i) => [x.pct > x.cap ? `${LABEL[i]} passives are ${fmt(x.pct - x.cap)}% over the ${x.cap}% cap` : "",
      x.weaponOver ? `${LABEL[i]} equipment boost is ${fmt(x.weaponOver)}% over the 400% cap` : ""]).flat().filter(Boolean);
    const killers = Object.entries(r.killers).map(([race, [p, m]]) => `${RACES[race] || race} ${p === m ? `${p}%` : `${p}% phys / ${m}% mag`}`);
    const same = killers.length === 12 && new Set(killers.map(x => x.replace(/^\S+ /, ""))).size === 1;
    const off = [...new Map(r.off.map(o => [o.id + o.why, o])).values()];
    const signed = (list, names) => names.map((n, i) => list[i] ? `${n} ${list[i]}%` : "").filter(Boolean).join(", ") || "none";
    const has = (key, html) => r.rows.some(x => x[key]) ? html : "";           // leave out columns that are all zero
    box.innerHTML = `<h2>Gear and stats</h2>
      <div class="gtabs">${members.map((m, i) => `<button type="button" class="chip${i === open ? " on" : ""}" data-open="${i}">${esc(m.name)}</button>`).join("")}</div>
      <div class="panel gpanel">
        <div class="gfields">
          ${field("Level", `<input type="number" data-set="level" min="1" max="${d.lv}" value="${k.level}">`)}
          ${d.nv ? field("EX rank", `<select data-set="ex">${options(0, 3, k.ex, n => n ? `EX ${n}` : "None")}</select>`) : ""}
          ${d.nv || u.rarity >= 7 ? field("Over-level", `<select data-set="over">${options(0, 10, k.over, n => `+${n}`)}</select>`) : ""}
          ${field("All pots", `<input type="checkbox" data-set="pots"${k.pots ? " checked" : ""}>`)}
          ${d.b ? field("Full EX bonus box", `<input type="checkbox" data-set="bonus"${k.bonus ? " checked" : ""}>`) : ""}
          <button type="button" class="chip" data-strip>Remove all gear</button>
        </div>
        <div class="gcols">
          <div class="gslots">${GEAR_SLOTS.map((l, i) => slotButton(`gear${i}`, l, k.gear[i], bad[i])).join("")}
            ${k.materia.map((m, i) => slotButton(`materia${i}`, `Materia ${i + 1}`, m)).join("")}
            ${d.nv ? slotButton("card", "Vision card", k.card) : ""}${slotButton("esper", "Esper", k.esper)}</div>
          <div class="gstats"><div class="gtable"><table><thead><tr><th>Stat</th><th>Total</th><th>Base</th><th>Passives</th><th>Gear</th>${has("esper", "<th>Esper</th>")}${has("fixed", "<th>Fixed</th>")}${has("leader", "<th>Leader</th>")}</tr></thead>
            <tbody>${r.rows.map((x, i) => `<tr><th>${LABEL[i]}</th><td class="gtotal">${fmt(x.total)}</td><td>${fmt(x.base)}</td>
              <td class="${x.pct >= x.cap ? "gcap" : ""}">${x.used}%</td>
              <td>${fmt(x.worn)}${x.weapon ? `<small class="${x.weapon >= 400 ? "gcap" : ""}">+${x.weapon}%</small>` : ""}</td>
              ${has("esper", `<td>${fmt(x.esper)}</td>`)}${has("fixed", `<td>${fmt(x.fixed)}</td>`)}${has("leader", `<td>${x.leader ? `+${fmt(x.leader)}%` : "–"}</td>`)}</tr>`).join("")}</tbody></table></div>
            <div class="gnotes">
              ${r.hands ? `<div>ATK per hand: right <b>${fmt(r.hands[0])}</b>, left <b>${fmt(r.hands[1])}</b></div>` : ""}
              ${wasted.map(w => `<div class="gcap">${w}</div>`).join("")}
              ${r.lb ? `<div><span class="muted">LB damage:</span> +${r.lb}%</div>` : ""}
              <div><span class="muted">Killers:</span> ${killers.length ? same ? `all races ${killers[0].replace(/^\S+ /, "")}` : killers.join(", ") : "none"}</div>
              ${r.elements.length ? `<div><span class="muted">Weapon element:</span> ${r.elements.map(e => ELEMENTS[e]).join(", ")}</div>` : ""}
              <div><span class="muted">Element resist:</span> ${signed(r.resist, ELEMENTS)}</div>
              <div><span class="muted">Ailment resist:</span> ${signed(r.ailment, AILS)}</div>
              ${off.length ? `<div><span class="muted">Not active:</span> ${off.map(o => `${esc(D.passives[o.id].n)} (${esc(o.why)})`).join(", ")}</div>` : ""}
            </div></div>
        </div>
        <p class="muted small">Stats on the status screen, before buffs. The esper counts at its highest star and level with the whole board open. Vision cards at max level.</p>
      </div>`;
  }

  /* ---- the picker ---- */
  const slotOf = where => { const m = /^(gear|materia)(\d)$/.exec(where); return m ? [m[1], +m[2]] : [where, null]; };
  function put(kit, where, key) {
    const [name, i] = slotOf(where), out = { ...kit, gear: [...kit.gear], materia: [...kit.materia] };
    if (i === null) out[name] = key; else out[name][i] = key;
    return out;
  }
  function candidates(u, where) {
    const [name, i] = slotOf(where);
    if (name === "card") return [...cards.values()].map(c => ({ key: c.id, name: c.name, type: c.series,
      hay: [c.name, c.series, ...c.levels.flatMap(l => l.abilities.map(a => a.name)), ...(D.cards[c.id].w || []).flatMap(([l, id]) => [l, D.givers[id]])].join(" "), pic: c.art ? `<img class="gvc" loading="lazy" src="cards/thumb/${esc(c.id)}.webp" alt="">` : "", card: `vc:${c.id}` }));
    if (name === "esper") return D.espers.map(e => ({ key: e.id, name: e.n, type: `★${e.star} Lv ${e.lv}`, hay: e.n, pic: "" }));
    const kinds = name === "materia" ? [6] : SLOT_KIND[i];
    return [...items.values()].filter(x => kinds.includes(D.gear[x.key]?.k)).map(x => {
      const hold = D.gear[x.key].k === 1 ? D.gear[x.key].h === 1 ? "two-handed" : "one-handed" : "";
      return { ...x, hold, hay: [x.hay, hold, ...(D.gear[x.key].w || []).map(([l]) => l)].join(" "), pic: skillIcon(x.icon, "small"), card: `item:${x.key}` };
    });
  }
  function openPicker(where) {
    const u = members[open], [name, i] = slotOf(where), now = calc(u);
    const before = new Set(now.problems.map(p => p.slot + p.why));
    const label = name === "gear" ? GEAR_SLOTS[i] : name === "materia" ? `Materia ${i + 1}` : name === "card" ? "Vision card" : "Esper";
    const all = candidates(u, where).map(c => {
      const r = calc(u, put(u.kit, where, c.key));
      return r.problems.some(p => !before.has(p.slot + p.why)) ? null : { ...c, gain: r.total.map((v, s) => v - now.total[s]) };
    }).filter(Boolean);
    const main = now.total[4] > now.total[2] ? 4 : 2;
    pick = { where, all, type: "", sort: pick?.sort ?? main, label };
    const hands = u.kit.gear.slice(0, 2).map(k => D.gear[k]), other = name === "gear" && i < 2 ? hands[1 - i] : null;
    const note = !BuildCalc.isWeapon(other) ? "" : other.h === 1 ? "The other hand holds a two-handed weapon, so this hand stays empty."
      : all.some(c => D.gear[c.key].k === 1) ? "" : "A second weapon needs a Dual Wield ability that covers both weapon types. Add one first, for example with a materia.";
    const types = name === "gear" && i < 4 ? [...new Set(all.map(c => c.type))].sort() : [];
    const dlg = document.getElementById("gearpick");
    dlg.innerHTML = `<div class="gphead"><b>${esc(label)}</b><span class="muted">${esc(u.name)}</span><button type="button" class="gx" data-close aria-label="Close">×</button></div>
      <div class="gpbar"><input type="text" id="gpq" placeholder="Name, type, ability or unit…" autocomplete="off" spellcheck="false">
        <label>Best for <select id="gpsort">${LABEL.map((l, s) => `<option value="${s}"${s === pick.sort ? " selected" : ""}>${l}</option>`).join("")}</select></label></div>
      ${types.length > 1 ? `<div class="gptypes">${types.map(t => `<button type="button" class="chip" data-type="${esc(t)}">${esc(t)}</button>`).join("")}</div>` : ""}
      ${note ? `<p class="muted gpnote">${note}</p>` : ""}
      <div class="gplist"></div>`;
    drawList();
    dlg.showModal();
    if (matchMedia("(hover: hover)").matches) document.getElementById("gpq").focus();
  }
  function drawList() {
    const alts = queryAlternatives(document.getElementById("gpq").value);
    const hits = pick.all.filter(c => (!pick.type || c.type === pick.type) && matchAlternatives(alts, c.hay))
      .sort((a, b) => b.gain[pick.sort] - a.gain[pick.sort] || a.name.localeCompare(b.name));
    document.querySelector("#gearpick .gplist").innerHTML = hits.slice(0, SHOWN).map(c => `<div class="gpitem">
        <span>${c.pic}</span><span class="gptext"><button type="button" data-take="${esc(c.key)}"${c.card ? ` data-card="${esc(c.card)}"` : ""}>${esc(c.name)}</button><span class="muted">${esc([c.type, c.hold, c.gives === c.name ? "" : c.gives].filter(Boolean).join(" · "))}</span>${giversHTML(entry(pick.where, c.key)?.w)}</span>
        <span class="gpgain">${[pick.sort, ...LABEL.keys()].filter((s, n, l) => l.indexOf(s) === n && (s === pick.sort || c.gain[s]))
          .map(s => `<span class="${c.gain[s] < 0 ? "down" : c.gain[s] ? "up" : ""}">${LABEL[s]} ${c.gain[s] > 0 ? "+" : ""}${fmt(c.gain[s])}</span>`).join("")}</span>
        ${c.card ? `<a class="gplink" href="${pageOf(pick.where, c.key)}" target="_blank" rel="noopener" title="Open its page" aria-label="Open the page of ${esc(c.name)}">↗</a>` : ""}</div>`).join("")
      + (hits.length > SHOWN ? `<p class="muted">${fmt(hits.length - SHOWN)} more. Search or pick a type to narrow it down.</p>` : hits.length || !pick.all.length ? "" : `<p class="muted">Nothing matches.</p>`);
  }
  const shut = () => { pick = { sort: pick?.sort }; document.getElementById("gearpick").close(); };

  const apply = kit => { members[open].kit = kit; draw(); changed(); };
  document.addEventListener("click", e => {
    const hit = name => e.target.closest(`[data-${name}]`);
    let el;
    if ((el = hit("open"))) { open = +el.dataset.open; draw(); }
    else if ((el = hit("gear"))) { open = +el.dataset.gear; draw(); document.getElementById("builder").scrollIntoView({ behavior: "smooth", block: "start" }); }
    else if ((el = hit("empty"))) apply(put(members[open].kit, el.dataset.empty, null));
    else if ((el = hit("pick"))) openPicker(el.dataset.pick);
    else if (hit("strip")) { const k = members[open].kit; apply({ ...k, gear: k.gear.map(() => null), materia: k.materia.map(() => null), card: null, esper: null }); }
    else if (hit("close") || e.target.id === "gearpick") shut();
    else if ((el = hit("take"))) { const kit = put(members[open].kit, pick.where, el.dataset.take); shut(); apply(kit); }
    else if ((el = hit("type"))) {
      pick.type = pick.type === el.dataset.type ? "" : el.dataset.type;
      document.querySelectorAll("#gearpick [data-type]").forEach(b => b.classList.toggle("on", b.dataset.type === pick.type));
      drawList();
    }
  });
  document.addEventListener("input", e => {
    if (e.target.id === "gpq") drawList();
    if (e.target.id === "gpsort") { pick.sort = +e.target.value; drawList(); }
  });
  document.addEventListener("change", e => {
    const name = e.target.dataset?.set;
    if (!name) return;
    const u = members[open], v = e.target.type === "checkbox" ? e.target.checked : Math.trunc(+e.target.value) || 0;
    apply({ ...u.kit, [name]: name === "level" ? Math.max(1, Math.min(D.units[u.id].lv, v)) : v });
  });

  return {
    load,
    start(team, onChange, leader) { members = team; changed = onChange; leaderFor = leader; },
    give(u, text) { u.kit = unpack(text, u.id); },
    state: () => Object.fromEntries(members.map((u, i) => [`k${i}`, u.kit && !isFresh(u) ? pack(u.kit) : ""])),
    show(i) { open = i; },
    summary: u => { const t = calc(u).total; return t[4] > t[2] ? `MAG ${fmt(t[4])}` : `ATK ${fmt(t[2])}`; },
    draw,
  };
})();
