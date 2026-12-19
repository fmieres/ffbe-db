/* The game's stat formula, read in its own code (docs/team_builder_plan.md). Data: data/builder.json (tools/build_builder.py).
   A build: { unit, level, ex, over, pots, bonus, gear: [right, left, head, body, accessory, accessory], materia: [...], card, esper, leader }
   gear and materia are item keys or null; leader is the stat lines of a leader skill that hit this unit, or null.
   Stats are [HP, MP, ATK, DEF, MAG, SPR]; passive parameters come in the order ATK, DEF, MAG, SPR, HP, MP. */
const BuildCalc = (() => {
  const HP = 0, MP = 1, ATK = 2, MAG = 4;
  const PARAM = [4, 5, 0, 1, 2, 3];                  // place of each stat in a passive's parameters
  const WEAPON_STAT = { 2: 1, 3: 2, 4: 3, 5: 4 };    // the code a weapon bonus (69, 99) uses for each stat
  const nums = text => text.split(",").map(v => parseInt(v, 10) || 0);
  const list = text => (text || "").split("&").map(v => parseInt(v, 10) || 0);
  const clamp = (v, top) => Math.max(0, Math.min(v, top));
  const isWeapon = g => g?.k === 1;

  /* who meets a key like "gender:1" (unit_traits.json row); a weapon key asks what is equipped */
  const TRAIT = { unit: 0, gender: 2, role: 3, series: 4, rarity: 5, tag: 6 };
  const meetsKey = (key, traits, worn) => {
    const i = key.indexOf(":"), kind = key.slice(0, i), value = key.slice(i + 1);
    if (kind === "weapon") return worn.some(g => g && g.t === +value);
    return !!traits && String(traits[TRAIT[kind]] ?? "").split(",").includes(value);
  };
  /* "or" parts: one that holds is enough; a plain part that fails is a no (UnitEquipUtil::checkEquipCondition) */
  function holds(parts, test) {
    let failed = null;
    for (const [what, either] of parts.map(p => [p, p[p.length - 1]])) {
      const ok = test(what);
      if (either) { if (ok) return true; failed ??= true; }
      else if (!ok) return false;
      else failed = false;
    }
    return !failed;
  }
  const canWear = (g, traits) => !g.c || holds(g.c, ([keys]) => keys.some(k => meetsKey(k, traits, [])));

  function collect(D, b, traits) {
    const u = D.units[b.unit], gear = b.gear.map(k => k && D.gear[k] || null), materia = (b.materia || []).map(k => k && D.gear[k] || null);
    const esper = b.esper ? D.espers.find(e => e.id === b.esper) : null, card = b.card ? D.cards[b.card] : null;
    const worn = [...b.gear, ...(b.materia || [])].filter(Boolean);
    const found = [];
    for (const [id, ex, lv] of u.p) if (ex <= b.ex && lv <= b.level) found.push([id, "unit"]);
    b.gear.forEach((k, i) => gear[i]?.p.forEach(id => found.push([id, k])));
    (b.materia || []).forEach((k, i) => materia[i]?.p.forEach(id => found.push([id, k])));
    if (esper) esper.p.forEach(id => found.push([id, "esper"]));
    if (card) for (const [id, rules, unknown] of card.p)
      if (!unknown && (!rules || rules.every(g => g.some(k => meetsKey(k, traits, gear))))) found.push([id, "card"]);
    const seen = new Set(), passives = [], off = [];
    for (const [id, from] of found) {
      const p = D.passives[id];
      if (p.s && seen.has(id)) { off.push({ id, from, why: "does not stack" }); continue; }
      seen.add(id);
      if (p.o && /^[em]/.test(from) && from !== "esper" && !p.o.includes(b.unit)) { off.push({ id, from, why: "not for this unit" }); continue; }
      if (p.c && !holds(p.c, ([kind, v]) => kind === 8 ? v.includes(b.esper)
        : kind === 6 ? worn.includes((v[0] === "22" ? "m" : "e") + v[1]) : true)) { off.push({ id, from, why: "its item is missing" }); continue; }
      passives.push({ id, from, p });
    }
    const effects = passives.flatMap(x => x.p.e.map(([t, text]) => ({ t, text, v: nums(text) })));
    return { u, gear, materia, esper, card, passives, off, of: t => effects.filter(e => e.t === t) };
  }

  /* what the unit may hold: its own types plus "Equip ..." abilities */
  const types = c => new Set([...c.u.q, ...c.of(5).map(e => e.v[0])]);
  /* two weapons: one Dual Wield ability must cover both types; a two-handed weapon never shares */
  const dualWield = (c, a, b) => a.h !== 1 && b.h !== 1 && (c.of(81).length > 0 || c.of(106).length > 0
    || c.of(14).some(e => e.text === "none" || (nums(e.text).includes(a.t) && nums(e.text).includes(b.t))));

  function problems(c, traits) {
    const out = [], ok = types(c), [r, l] = c.gear;
    c.gear.forEach((g, i) => {
      if (g && !ok.has(g.t)) out.push({ slot: i, why: "this unit can't equip that type" });
      else if (g && !canWear(g, traits)) out.push({ slot: i, why: "only for certain units" });
    });
    if (r && l && (r.h === 1 && isWeapon(r) || l.h === 1 && isWeapon(l))) out.push({ slot: 1, why: "a two-handed weapon takes both hands" });
    else if (isWeapon(r) && isWeapon(l) && !dualWield(c, r, l)) out.push({ slot: 1, why: "two weapons need a Dual Wield ability for both types" });
    return out;
  }

  function stats(D, b, traits) {
    const c = collect(D, b, traits), { u, gear } = c, [right, left] = gear;
    const two = isWeapon(right) && isWeapon(left) && dualWield(c, right, left);
    const single = right && left ? (isWeapon(right) !== isWeapon(left) ? (isWeapon(right) ? right : left) : null) : [right, left].find(isWeapon) || null;
    const bare = single && !(right && left);                   // one weapon and no shield: doublehand works
    const hand = code => bare && (code === 2 || (code === 1 ? single.h === 1 : code === 0 && single.h !== 1));
    const wears = (type, mode) => gear.some(g => g && g.t === type && (!mode || (isWeapon(g) && g.h === 1) || (mode === 2 && bare)));
    const cap = u.nv === 2 ? 600 : 400, rate = D.growth[u.g][b.level - 1] || 0;
    const ids = b.gear.filter(Boolean).map(k => k.slice(1));
    const total = [], rows = [];
    for (let s = 0; s < 6; s++) {
      const q = PARAM[s], [lo, hi, pot, extra] = u.s[s];
      const grown = lo + Math.trunc((hi - lo) * rate / 100);
      let ex = 0;
      for (let n = 0; n < b.ex; n++) ex += u.x?.[n]?.[s] || 0;
      const parts = { level: grown, pots: b.pots ? pot + extra : 0, ex, bonus: b.bonus && u.b ? u.b[s] : 0,
        over: Math.trunc(hi / 100 * (b.over || 0)), card: c.card?.s[s] || 0 };
      const base = Object.values(parts).reduce((x, y) => x + y, 0);
      let pct = c.of(1).reduce((n, e) => n + (e.v[q] || 0), 0);
      for (const e of c.of(6)) if (wears(e.v[0], e.v[7])) pct += e.v[q + 1] || 0;
      for (const e of c.of(74)) {
        const want = e.text.split(",")[0].split("&");
        pct += (e.v[q + 1] || 0) * ids.filter(i => want.includes(i)).length;
      }
      const used = Math.min(pct, cap), leader = b.leader?.[s] || 0;
      const own = base + Math.trunc(base * (used + leader) / 100);
      const flat = gear.reduce((n, g) => n + (g?.s[s] || 0), 0);
      let one = 0, pair = 0;
      if (s >= ATK) {
        const code = WEAPON_STAT[s];
        if (s === ATK) one += clamp(c.of(13).reduce((n, e) => n + (hand(e.v[2] || 0) ? e.v[0] : 0), 0), 400);
        if (s === MAG) one += clamp(c.of(70).reduce((n, e) => n + (hand(e.v[2] || 0) ? e.v[0] : 0), 0), 400);
        if (single) for (const e of c.of(99)) if (e.v[0] === code)
          one += e.v[1] * list(e.text.split(",")[2]).filter(t => t === 0 || gear.some(g => g && g.t === t)).length;
        if (two) for (const e of c.of(69)) if (e.v[0] === code) {
          const want = list(e.text.split(",")[2] || "0");
          let l = false, r = false;
          if (want[0]) for (const t of want) { if (!l && t === left.t) l = true; else if (!r && t === right.t) r = true; }
          if (!want[0] || l + r === want.length) pair += e.v[1];
        }
      }
      const weapon = clamp(one, 400) || clamp(pair, 400), over = Math.max(0, (one || pair) - 400);
      const worn = flat + Math.trunc(flat * weapon / 100);
      const share = c.esper ? Math.min(300, c.esper.g[s] + clamp(c.of(63).filter(e => !e.v[6] || e.v[6] === +c.esper.id)
        .reduce((n, e) => n + (e.v[q] || 0), 0), 300)) : 0;
      const esper = c.esper ? Math.trunc(c.esper.s[s] * share / 10000) : 0;
      const fixed = Math.min(10000, c.of(89).reduce((n, e) => n + (e.v[q] || 0), 0));
      total[s] = own + worn + esper + fixed;
      rows[s] = { total: total[s], base, parts, pct, used, cap, leader, own, flat, weapon, weaponOver: over, worn, share, esper, fixed };
    }
    const hands = two ? [total[ATK] - left.s[ATK], total[ATK] - right.s[ATK]] : null;
    const eight = (key, type) => Array.from({ length: 8 }, (_, i) => (u[key]?.[i] || 0) + (c.esper?.[key][i] || 0) + (key === "r" ? c.card?.r?.[i] || 0 : 0)
      + gear.reduce((n, g) => n + (g?.[key]?.[i] || 0), 0) + c.of(type).reduce((n, e) => n + (e.v[i] || 0), 0));
    const killers = {};
    for (const e of c.of(11)) {
      const [races, phys, mag] = e.text.split(",").map(list);
      races.forEach((r, i) => { const k = killers[r] ??= [0, 0]; k[0] += phys[i] || 0; k[1] += mag?.[i] || 0; });
    }
    for (const k of Object.values(killers)) { k[0] = Math.min(300, k[0]); k[1] = Math.min(300, k[1]); }
    return { rows, total, hands, two, single, elements: [...new Set([right, left].flatMap(g => g?.el || []))],
      resist: eight("r", 3), ailment: eight("l", 2), killers, lb: Math.min(300, c.of(68).reduce((n, e) => n + e.v[0], 0)),
      problems: problems(c, traits), off: c.off };
  }
  return { stats, collect, problems, types, canWear, isWeapon };
})();
if (typeof module !== "undefined") module.exports = BuildCalc;
