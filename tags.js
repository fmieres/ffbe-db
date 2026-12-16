/* All unit tags by group, with how many JP units have each */
(async () => {
  const tags = await allTags();
  document.getElementById("groups").innerHTML = TAG_GROUPS.map(g => {
    const list = [...tags.values()].filter(t => t.group === g);
    return list.length ? `<h2>${esc(g)}</h2><div class="panel tagcloud">${list.map(t =>
      `<a class="tag" href="tag.html?id=${esc(t.id)}">${esc(t.name)} <span class="muted">${t.units.length}</span></a>`).join("")}</div>` : "";
  }).join("");
  keepScroll();
})();
