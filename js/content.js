import { db, configured } from "../firebase/firebase-init.js";
import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { esc } from "./ui.js";
import { catById, DEFAULT_FAQS } from "./data.js";
import { observeReveals } from "./app.js";

export const loadingHTML = `<div class="loading" role="status" aria-label="Loading"><i></i><i></i><i></i></div>`;
export const offlineHTML = `<div class="empty"><div class="big">✦</div><h3>This section is waking up</h3><p>The studio's database has not been connected yet. If you are the owner, add your Firebase settings in <code>firebase/firebase-config.js</code> (see README).</p></div>`;
const secs = (t) => (t && t.seconds) || 0;

export async function fetchPublished(col) {
  if (!configured) return null;
  const snap = await getDocs(query(collection(db, col), where("published", "==", true)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => secs(b.createdAt) - secs(a.createdAt));
}
export async function fetchFaqs() {
  if (!configured) return DEFAULT_FAQS;
  try {
    const snap = await getDocs(collection(db, "faqs"));
    const list = snap.docs.map((d) => d.data()).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
    return list.length ? list : DEFAULT_FAQS;
  } catch { return DEFAULT_FAQS; }
}
export const faqHTML = (list) => `<div class="faq">${list.map((f) => `<details class="reveal"><summary>${esc(f.q)}</summary><div class="ans">${esc(f.a)}</div></details>`).join("")}</div>`;

export function artCard(a, i) {
  const c = catById(a.category);
  return `<article class="art reveal" data-i="${i}">
    <button class="art-img" type="button" data-open="${i}" aria-label="View ${esc(a.title)} full screen"><img loading="lazy" decoding="async" src="${a.image}" alt="${esc(a.title)}${c ? " - " + esc(c.name) : ""}"></button>
    <div class="art-body"><h3>${esc(a.title)}</h3><span class="muted small">${esc(c ? c.name : "Artwork")}</span>
    <a class="btn btn-soft btn-sm" href="order.html?category=${encodeURIComponent(a.category || "")}&amp;inspired=${encodeURIComponent(a.title)}">Order similar artwork</a></div></article>`;
}

export function openLightbox(items, start) {
  let i = start, lb = document.getElementById("lb");
  if (!lb) {
    lb = document.createElement("div"); lb.id = "lb"; lb.className = "lb"; lb.setAttribute("role", "dialog"); lb.setAttribute("aria-modal", "true"); lb.setAttribute("aria-label", "Artwork preview");
    lb.innerHTML = `<button class="lb-b lb-x" aria-label="Close preview">×</button><button class="lb-b lb-p" aria-label="Previous artwork">‹</button><button class="lb-b lb-n" aria-label="Next artwork">›</button><figure><img alt=""><figcaption></figcaption></figure>`;
    document.body.appendChild(lb);
  }
  const img = lb.querySelector("img"), cap = lb.querySelector("figcaption");
  const prev = document.activeElement;
  const show = () => {
    const a = items[i], c = catById(a.category);
    img.src = a.image; img.alt = a.title;
    cap.innerHTML = `<strong>${esc(a.title)}</strong> <span style="opacity:.8">· ${esc(c ? c.name : "")}</span>${a.description ? `<p>${esc(a.description)}</p>` : ""}<a class="btn btn-blush btn-sm" href="order.html?category=${encodeURIComponent(a.category || "")}&inspired=${encodeURIComponent(a.title)}">Order similar artwork</a>`;
  };
  const go = (d) => { i = (i + d + items.length) % items.length; show(); };
  const close = () => { lb.classList.remove("show"); document.body.classList.remove("no-scroll"); document.removeEventListener("keydown", key); prev && prev.focus && prev.focus(); };
  const key = (e) => { if (e.key === "Escape") close(); if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); };
  lb.querySelector(".lb-x").onclick = close; lb.querySelector(".lb-p").onclick = () => go(-1); lb.querySelector(".lb-n").onclick = () => go(1);
  lb.onclick = (e) => { if (e.target === lb) close(); };
  lb.querySelectorAll(".lb-p,.lb-n").forEach((b) => (b.style.display = items.length > 1 ? "" : "none"));
  document.addEventListener("keydown", key);
  show(); document.body.classList.add("no-scroll");
  requestAnimationFrame(() => { lb.classList.add("show"); lb.querySelector(".lb-x").focus(); });
}

export function mountGallery(host, items, limit) {
  const list = limit ? items.slice(0, limit) : items;
  host.innerHTML = list.map(artCard).join("");
  host.querySelectorAll("[data-open]").forEach((b) => (b.onclick = () => openLightbox(list, +b.dataset.open)));
  observeReveals(host);
}
