import { db, configured } from "../firebase/firebase-init.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { esc, toast } from "./ui.js";
import { onUser, logout } from "./auth.js";

const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- shared site settings (announcement, contact, social) ---------- */
export const DEFAULT_SETTINGS = { announcement: "Custom commissions are open. Every artwork is made just for you.", currency: "Rs." };
export const settingsPromise = (async () => {
  if (!configured) return { ...DEFAULT_SETTINGS };
  try {
    const s = await getDoc(doc(db, "settings", "site"));
    return { ...DEFAULT_SETTINGS, ...(s.exists() ? s.data() : {}) };
  } catch (e) { console.warn("Settings unavailable:", e.code || e.message); return { ...DEFAULT_SETTINGS }; }
})();

function applySettings(s) {
  const a = document.getElementById("announce-text");
  if (a) a.textContent = s.announcement || DEFAULT_SETTINGS.announcement;
  const digits = (v) => String(v || "").replace(/\D/g, "");
  const map = {
    email: [s.contactEmail, (v) => `mailto:${v}`],
    phone: [s.contactPhone, (v) => `tel:${v.replace(/[^\d+]/g, "")}`],
    whatsapp: [s.whatsapp, (v) => `https://wa.me/${digits(v)}`],
    note: [s.contactNote, null]
  };
  document.querySelectorAll("[data-contact]").forEach((el) => {
    const [val, href] = map[el.dataset.contact] || [];
    if (val) {
      el.textContent = val; if (href && el.tagName === "A") el.href = href(val);
      el.closest("[data-contact-row]")?.removeAttribute("hidden");
    } else if (el.closest("[data-contact-row]")) el.closest("[data-contact-row]").hidden = true;
  });
  const links = [["Instagram", s.instagram], ["Facebook", s.facebook], ["TikTok", s.tiktok], ["Pinterest", s.pinterest], ["YouTube", s.youtube]].filter(([, u]) => /^https?:\/\//i.test(u || ""));
  document.querySelectorAll(".social-slot").forEach((slot) => {
    slot.innerHTML = links.length
      ? links.map(([n, u]) => `<a class="chip" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${n}</a>`).join("")
      : `<span class="muted small">Social links will appear here soon.</span>`;
  });
  const hasAny = Object.values(map).some(([v]) => v) || links.length;
  document.querySelectorAll("[data-contact-empty]").forEach((el) => (el.hidden = !!hasAny));
}
settingsPromise.then(applySettings);

/* ---------- navigation ---------- */
const nav = document.querySelector(".nav");
const burger = document.getElementById("burger");
burger?.addEventListener("click", () => {
  const open = nav.classList.toggle("open");
  burger.setAttribute("aria-expanded", open);
  document.body.classList.toggle("menu-open", open);
});
document.querySelectorAll(".dd-btn").forEach((b) => {
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    const li = b.closest(".dd"); const open = !li.classList.contains("open");
    document.querySelectorAll(".dd.open").forEach((x) => { x.classList.remove("open"); x.querySelector(".dd-btn").setAttribute("aria-expanded", "false"); });
    li.classList.toggle("open", open); b.setAttribute("aria-expanded", open);
  });
});
document.addEventListener("click", () => document.querySelectorAll(".dd.open").forEach((x) => { x.classList.remove("open"); x.querySelector(".dd-btn").setAttribute("aria-expanded", "false"); }));
document.addEventListener("keydown", (e) => { if (e.key === "Escape") document.querySelectorAll(".dd.open").forEach((x) => { x.classList.remove("open"); x.querySelector(".dd-btn").setAttribute("aria-expanded", "false"); }); });
const hdr = document.querySelector(".site-header");
const onScroll = () => hdr && hdr.classList.toggle("scrolled", window.scrollY > 8);
onScroll(); window.addEventListener("scroll", onScroll, { passive: true });

/* ---------- page transitions ---------- */
document.addEventListener("click", (e) => {
  const a = e.target.closest("a[href]");
  if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 || a.target === "_blank" || a.hasAttribute("download")) return;
  const u = new URL(a.href, location.href);
  if (u.origin !== location.origin || (u.pathname === location.pathname && u.search === location.search) || /^(mailto|tel):/.test(a.getAttribute("href"))) return;
  if (reduce) return;
  e.preventDefault();
  document.body.classList.add("leaving");
  setTimeout(() => (location.href = a.href), 240);
});
window.addEventListener("pageshow", (e) => { if (e.persisted) document.body.classList.remove("leaving"); });

/* ---------- scroll reveal ---------- */
export function observeReveals(root = document) {
  const items = root.querySelectorAll(".reveal:not(.in)");
  if (reduce || !("IntersectionObserver" in window)) { items.forEach((i) => i.classList.add("in")); return; }
  const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }), { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  items.forEach((el, i) => { el.style.transitionDelay = `${Math.min(i % 6, 5) * 60}ms`; io.observe(el); });
}
observeReveals();

/* ---------- floating hearts & stars ---------- */
if (!reduce && document.body.dataset.deco !== "off") {
  const wrap = document.createElement("div");
  wrap.className = "floaties"; wrap.setAttribute("aria-hidden", "true");
  const glyphs = ["✦", "♡", "✧", "♡", "✦"];
  for (let i = 0; i < 9; i++) {
    const s = document.createElement("span");
    s.textContent = glyphs[i % glyphs.length];
    s.style.cssText = `left:${(i * 11 + 4) % 96}%;font-size:${12 + (i * 7) % 14}px;animation-duration:${16 + (i * 5) % 14}s;animation-delay:${-(i * 3.1)}s`;
    wrap.appendChild(s);
  }
  document.body.appendChild(wrap);
}

/* ---------- opening intro (once per browser session) ---------- */
(function intro() {
  const el = document.getElementById("intro");
  if (!el) return;
  const seen = (() => { try { return sessionStorage.getItem("sketchly_intro"); } catch { return "1"; } })();
  if (seen || reduce) { el.remove(); return; }
  document.body.classList.add("no-scroll");
  const end = () => {
    if (el.classList.contains("out")) return;
    el.classList.add("out"); document.body.classList.remove("no-scroll");
    try { sessionStorage.setItem("sketchly_intro", "1"); } catch {}
    setTimeout(() => el.remove(), 800);
  };
  el.hidden = false; requestAnimationFrame(() => el.classList.add("go"));
  el.addEventListener("click", end);
  setTimeout(end, 2600);
})();

document.querySelectorAll(".yr").forEach((e) => (e.textContent = new Date().getFullYear()));

/* ---------- auth-aware navigation: Login / Sign Up  <->  My Account / Logout ---------- */
const guestNav = () => `<a href="login.html"${location.pathname.endsWith("login.html") ? ' aria-current="page"' : ""}>Login</a><a class="signup-link" href="signup.html"${location.pathname.endsWith("signup.html") ? ' aria-current="page"' : ""}>Sign Up</a>`;
const userNav = () => `<a href="account.html"${location.pathname.endsWith("account.html") ? ' aria-current="page"' : ""}>My Account</a><button class="logout-btn" type="button">Logout</button>`;
function renderAuthNav(loggedIn) {
  document.querySelectorAll(".nav-auth").forEach((li) => {
    li.innerHTML = loggedIn ? userNav() : guestNav();
    li.querySelector(".logout-btn")?.addEventListener("click", async () => {
      try { await logout(); toast("You have been logged out.", "info"); if (/account\.html$/.test(location.pathname)) setTimeout(() => (location.href = "index.html"), 500); }
      catch { toast("Could not log out. Please try again.", "error"); }
    });
  });
}
let cachedIn = false; try { cachedIn = localStorage.getItem("sk_in") === "1"; } catch {}
renderAuthNav(cachedIn); // avoids a flash while Firebase restores the session
onUser((u) => { try { u ? localStorage.setItem("sk_in", "1") : localStorage.removeItem("sk_in"); } catch {} renderAuthNav(!!u); });
