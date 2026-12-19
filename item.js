/* One item (data/item/<key>.json from tools/build_items.py): stats, element and resistances, the abilities it gives
   with their effects, the game's description, and where to get it. */
(async () => {
  const key = new URLSearchParams(location.search).get("id") || "";
  const page = document.getElementById("page");
  let it;
  try { it = await getJSON(`data/item/${encodeURIComponent(key)}.json`); }
  catch { page.innerHTML = `<p class="muted">No item with id ${esc(key)}. <a href="items.html">All items →</a></p>`; return; }
  document.title = `${it.name} · Item · FFBE JP Offline DB`;
  const st = STAT_NAMES.filter(([k]) => it.stats[k]);
  page.innerHTML = `
    <p class="crumbs"><a href="items.html">All items</a> · <a href="items.html?kind=${encodeURIComponent(it.group)}">${esc(it.group)}</a>
      ${it.type !== it.group ? `· <a href="items.html?type=${encodeURIComponent(it.type)}">${esc(it.type)}</a>` : ""}</p>
    <div class="ithero">
      ${it.icon ? `<img class="itbig" src="icons/skill/${esc(it.icon)}.png" alt="" onerror="this.remove()">` : ""}
      <div>
        <h1>${esc(it.name)}</h1>
        <p class="muted">${esc(itemTypeText(it))} · ID ${esc(it.id)}</p>
        ${it.short ? `<p>${esc(it.short)}</p>` : ""}
      </div>
    </div>
    <div class="grid2">
      <div>
        <h2>Stats</h2>
        ${st.length ? `<table class="vcstat"><tbody>${st.map(([k, l]) => `<tr><td>${l}</td><td class="num"><b>+${it.stats[k].toLocaleString()}</b></td></tr>`).join("")}</tbody></table>`
          : `<p class="muted">${it.group === "Materia" ? "Materia add no stats: they give their abilities." : "No stats."}</p>`}
        <div class="ittraits">${itemTraitsHTML(it)}</div>
      </div>
      <div>
        <h2>Where to get it</h2>
        ${it.sources.length ? it.sources.map(x => `<div class="srcline">${sourceLine(x)}</div>`).join("")
          : `<p class="muted">Not found in the game data (may be a drop or a removed event).</p>`}
      </div>
    </div>
    <h2>Abilities</h2>
    ${it.abilities.length ? it.abilities.map(a => `<div class="vcab">
      <div class="withicon">${skillIcon(a.icon)}<a href="skill.html?id=${a.id}"><b>${esc(a.name)}</b></a>
        <span class="muted">${a.passive ? "passive" : "can use"}</span></div>
      <div class="effects">${a.effects.map(e => `<div class="ef">${effectText(e)}</div>`).join("")}</div>
    </div>`).join("") : `<p class="muted">This item gives no ability.</p>`}
    <p class="muted small">${it.group === "Materia" ? "Socket the materia" : "Equip the item"} and the unit gets these abilities.</p>
    ${it.long && it.long !== it.short ? `<h2>Description</h2><p class="lore">${esc(it.long)}</p>` : ""}`;
})();
