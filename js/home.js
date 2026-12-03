import { configured } from "../firebase/firebase-init.js";
import { esc, fmtDate } from "./ui.js";
import { CATEGORIES } from "./data.js";
import { fetchPublished, fetchFaqs, faqHTML, mountGallery, loadingHTML, offlineHTML } from "./content.js";
import { observeReveals } from "./app.js";

document.getElementById("home-cats").innerHTML = CATEGORIES.slice(0, 6).map((c) => `
  <article class="card cat-card reveal"><div class="cat-ico">${c.icon}</div><h3>${c.name}</h3><p>${c.desc}</p>
  <div class="row"><a class="btn btn-ghost btn-sm" href="gallery.html?cat=${c.id}">Explore</a><a class="btn btn-soft btn-sm" href="order.html?category=${c.id}">Order</a></div></article>`).join("");
observeReveals(document.getElementById("home-cats"));

const feat = document.getElementById("featured");
(async () => {
  feat.innerHTML = loadingHTML;
  try {
    const items = await fetchPublished("gallery");
    if (items === null) { feat.innerHTML = offlineHTML; return; }
    if (!items.length) { feat.innerHTML = `<div class="empty"><div class="big">♡</div><h3>Our gallery is being filled</h3><p>New artworks will appear here as soon as the studio publishes them. In the meantime you can already place a custom order.</p><a class="btn btn-primary" href="order.html">Order your artwork</a></div>`; return; }
    feat.className = "gal"; mountGallery(feat, items, 6);
  } catch (e) { console.warn(e); feat.innerHTML = `<div class="notice err">We could not load the gallery right now. Please refresh in a moment.</div>`; }
})();

const rv = document.getElementById("reviews");
(async () => {
  rv.innerHTML = loadingHTML;
  try {
    const items = await fetchPublished("reviews");
    if (items === null) { rv.innerHTML = offlineHTML; return; }
    if (!items.length) { rv.innerHTML = `<div class="empty"><div class="big">✦</div><h3>No reviews yet</h3><p>Reviews here come only from real customers whose artwork has been delivered. Yours could be the first.</p></div>`; return; }
    rv.className = "grid g-3";
    rv.innerHTML = items.slice(0, 6).map((r) => `<article class="card review reveal"><div class="stars" aria-label="${r.rating} out of 5 stars">${"★".repeat(r.rating || 5)}${"☆".repeat(5 - (r.rating || 5))}</div><blockquote>“${esc(r.text)}”</blockquote><strong>${esc(r.name)}</strong> <span class="muted small">${fmtDate(r.createdAt)}</span></article>`).join("");
    observeReveals(rv);
  } catch (e) { console.warn(e); rv.innerHTML = `<div class="notice err">Reviews could not be loaded right now.</div>`; }
})();

fetchFaqs().then((l) => { const h = document.getElementById("faq-prev"); h.innerHTML = faqHTML(l.slice(0, 4)); observeReveals(h); });
