import { CATEGORIES, catById } from "./data.js";
import { fetchPublished, mountGallery, loadingHTML, offlineHTML } from "./content.js";

const bar = document.getElementById("filters"), host = document.getElementById("gallery");
let items = [], active = new URLSearchParams(location.search).get("cat") || "all";
if (active !== "all" && !catById(active)) active = "all";

function buildFilters() {
  const present = new Set(items.map((i) => i.category));
  const cats = [["all", "All"], ...CATEGORIES.map((c) => [c.id, c.name])];
  bar.innerHTML = cats.map(([id, n]) => `<button type="button" data-f="${id}" aria-pressed="${id === active}">${n}</button>`).join("");
  bar.querySelectorAll("button").forEach((b) => (b.onclick = () => { active = b.dataset.f; history.replaceState(null, "", active === "all" ? "gallery.html" : `gallery.html?cat=${active}`); buildFilters(); render(); }));
}
function render() {
  const list = active === "all" ? items : items.filter((i) => i.category === active);
  if (!list.length) {
    const c = catById(active);
    host.className = ""; host.innerHTML = `<div class="empty"><div class="big">✦</div><h3>${items.length ? `No ${c ? c.name.toLowerCase() : "artworks"} published yet` : "Our gallery is being filled"}</h3><p>${items.length ? "Try another category, or tell us what you have in mind." : "The studio is adding its first artworks. You can still place a custom order today."}</p><a class="btn btn-primary" href="order.html${c ? "?category=" + c.id : ""}">Order your artwork</a></div>`;
    return;
  }
  host.className = "gal"; mountGallery(host, list);
}
(async () => {
  buildFilters(); host.innerHTML = loadingHTML;
  try {
    const r = await fetchPublished("gallery");
    if (r === null) { host.innerHTML = offlineHTML; return; }
    items = r; buildFilters(); render();
  } catch (e) { console.warn(e); host.innerHTML = `<div class="notice err">We could not load the gallery. Please check your connection and refresh.</div>`; }
})();
