import { db, configured, customerServices } from "../firebase/firebase-init.js";
import { doc, getDoc, setDoc, addDoc, collection, query, orderBy, limit, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { esc, toast, fmtDate, sha256, modal, confirmBox } from "./ui.js";
import { STATUSES, STATUS_HELP } from "./data.js";
import { settingsPromise } from "./app.js";
import { normKey, readHashKey, storeKey, storedKey, forgetKey, sessionUser, isMember, claim } from "./secure.js";

const $ = (id) => document.getElementById(id);
const res = $("result");
if (!configured) $("config-warning").hidden = false;
const q = new URLSearchParams(location.search).get("ref");
if (q) $("ref").value = q;

const normRef = (v) => {
  const s = v.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return s.length === 13 && s.startsWith("SKT") ? `SKT-${s.slice(3, 8)}-${s.slice(8)}` : v.trim().toUpperCase();
};
const money = (n, cur) => `${cur ? cur + " " : ""}${Number(n).toLocaleString("en-US")}`;
let lastTry = 0;
let unsubChat = null;      // live message listener for the order currently on screen

const notFound = () => { res.innerHTML = `<div class="notice err" role="alert"><strong>We couldn't find that order.</strong> Check the reference and the last 4 digits of the contact number you ordered with. Both must match.</div>`; };

/* ---------- classic lookup: reference + last 4 digits (unchanged behaviour) ---------- */
$("track-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const ref = normRef($("ref").value), last4 = $("last4").value.replace(/\D/g, "");
  const f1 = $("ref").closest(".field"), f2 = $("last4").closest(".field");
  f1.classList.toggle("invalid", !/^SKT-[A-Z0-9]{5}-[A-Z0-9]{5}$/.test(ref));
  f2.classList.toggle("invalid", last4.length !== 4);
  if (f1.classList.contains("invalid") || f2.classList.contains("invalid")) return;
  if (!configured) return toast("Order tracking is not switched on yet.", "error");
  if (Date.now() - lastTry < 1500) return toast("Please wait a moment before trying again.", "info");
  lastTry = Date.now();
  const btn = $("track-btn"); btn.disabled = true; btn.textContent = "Looking…";
  res.innerHTML = `<div class="loading"><i></i><i></i><i></i></div>`;
  try {
    const snap = await getDoc(doc(db, "tracking", ref));
    const ok = snap.exists() && snap.data().vh === (await sha256(`${ref}|${last4}`));
    if (!ok) return notFound();
    await show(snap.data());
  } catch (err) {
    console.error(err);
    res.innerHTML = `<div class="notice err" role="alert">Something went wrong while checking your order. Please check your connection and try again.</div>`;
  } finally { btn.disabled = false; btn.textContent = "Track my order"; }
});

/* ---------- private link / code: unlocks the order AND private messaging ---------- */
async function openWithKey(ref, key) {
  res.innerHTML = `<div class="loading"><i></i><i></i><i></i></div>`;
  try {
    await claim(ref, key);          // rejected by the security rules unless the key is right
    storeKey(ref, key);
    history.replaceState(null, "", `${location.pathname}?ref=${encodeURIComponent(ref)}`); // drop the key from the address bar
  } catch (err) {
    console.warn("claim failed", err.code || err.message);
    const off = err.code === "auth/operation-not-allowed" || err.code === "auth/admin-restricted-operation";
    res.innerHTML = `<div class="notice err" role="alert">${off
      ? "<strong>Private messaging is not switched on yet.</strong> You can still track your order below with your reference and the last 4 digits."
      : "<strong>That private link or code did not work.</strong> It may be incorrect or the studio may have replaced it. You can still track your order below, or ask the studio for a new link."}</div>`;
    return;
  }
  try {
    const snap = await getDoc(doc(db, "tracking", ref));
    if (!snap.exists()) return notFound();
    await show(snap.data());
  } catch (err) { console.error(err); res.innerHTML = `<div class="notice err" role="alert">Could not load your order. Please try again.</div>`; }
}
if (q && readHashKey() && configured) openWithKey(normRef(q), readHashKey());

/* ---------- order card ---------- */
async function show(t, { keepScroll = false } = {}) {
  render(t, await settingsPromise, keepScroll);
  mountSecure(t);
}

function render(t, s, keepScroll) {
  if (unsubChat) { unsubChat(); unsubChat = null; }
  const idx = STATUSES.indexOf(t.status), cancelled = t.status === "Cancelled";
  const cur = t.currency || s.currency || "";
  const updates = [...(t.updates || [])].reverse();
  res.innerHTML = `<div class="card" style="max-width:760px;margin:0 auto;animation:stepin .5s">
    <p class="muted small" style="margin:0">Order reference</p><h2 style="margin-bottom:.4rem">${esc(t.ref)}</h2>
    <span class="badge ${cancelled ? "cancelled" : ""}">${esc(t.status)}</span>
    <p style="margin-top:.7rem">${esc(STATUS_HELP[t.status] || "")}</p>
    ${cancelled ? "" : `<div class="progress-steps" role="img" aria-label="Step ${idx + 1} of 8">${STATUSES.slice(0, 8).map((_, i) => `<i class="${i <= idx ? "on" : ""}"></i>`).join("")}</div>`}
    <div class="info-grid">
      <div><small>Artwork category</small>${esc(t.category)}</div>
      <div><small>Submitted</small>${fmtDate(t.createdAt)}</div>
      <div><small>Quoted price</small>${t.quote != null ? `<strong>${esc(money(t.quote, cur))}</strong>` : "Not quoted yet"}</div>
      <div><small>Payment</small>Cash on delivery</div>
    </div>
    ${t.quote != null ? `<p class="small">Payment is collected in cash when your artwork is delivered or handed over. Nothing is paid online.</p>` : `<p class="small">Every artwork is unique. We will confirm your custom price after reviewing your request.</p>`}
    <h3 style="margin-top:1.4rem">Order updates</h3>
    <ul class="timeline">${updates.map((u) => `<li><strong>${esc(u.status)}</strong> <span class="muted small">· ${fmtDate(u.at, true)}</span>${u.note ? `<br>${esc(u.note)}` : ""}</li>`).join("")}</ul>
    <section id="secure-area" class="secure-area" aria-live="polite"></section>
    ${t.status === "Delivered" ? `<div class="price-note" style="margin-top:1rem">
  Your artwork has been delivered! You can submit your review from
  <a href="account.html">My Account → My Reviews</a>.
</div>` : ""}</div>`;
  if (!keepScroll) res.scrollIntoView({ behavior: "smooth", block: "start" });
  
}

/* ---------- private area: quotation decision + messages ---------- */
async function mountSecure(t) {
  const host = $("secure-area"); if (!host) return;
  host.innerHTML = `<p class="muted small">Checking private messaging…</p>`;
  let member = false;
  try {
    const user = await sessionUser();
    if (user) member = await isMember(t.ref, user);
    if (!member && storedKey(t.ref)) {
      try { await claim(t.ref, storedKey(t.ref)); member = true; }
      catch (e) { if (e.code === "permission-denied") forgetKey(t.ref); }
    }
  } catch (e) { console.warn("private area unavailable", e.code || e.message); }
  if (!$("secure-area") || $("secure-area") !== host) return;   // another order was opened meanwhile
  member ? renderUnlocked(host, t) : renderLocked(host, t);
}

function renderLocked(host, t) {
  host.innerHTML = `<h3 style="margin-top:1.4rem">Private messages</h3>
    <p class="small">Message the studio and respond to your quotation here. Only you and the studio can see this. To unlock it, open the private link you were given when you ordered, or enter your private messaging code. Lost it? Ask the studio to send it again.</p>
    <form id="code-form" class="code-form" novalidate><label class="sr" for="code">Private messaging code</label>
      <input id="code" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX" maxlength="40">
      <button class="btn btn-primary btn-sm" type="submit">Unlock</button></form>`;
  $("code-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const key = normKey($("code").value);
    if (!key) return toast("That code doesn't look right. It has 25 letters and numbers.", "error");
    const b = e.target.querySelector("button"); b.disabled = true; b.textContent = "Checking…";
    try { await claim(t.ref, key); storeKey(t.ref, key); toast("Private messaging unlocked."); await mountSecure(t); }
    catch (err) {
      console.warn(err.code || err.message);
      toast(err.code === "permission-denied" ? "That code does not match this order." : err.code?.startsWith("auth/") ? "Private messaging is not switched on yet." : "Could not check the code. Please try again.", "error", 6000);
      b.disabled = false; b.textContent = "Unlock";
    }
  });
}

const CHOICE_TEXT = { accept: "You accepted this quotation", lower: "You asked for a lower price", cancel: "You asked to cancel this order" };

function renderUnlocked(host, t) {
  host.innerHTML = `<h3 style="margin-top:1.4rem">Private messages</h3>
    <p class="small muted">Only you and the studio can see this conversation.</p>
    <div id="decision-box"></div>
    <div class="chat" id="chat-log" role="log" aria-live="polite" aria-label="Messages with the studio"><p class="muted small">Loading messages…</p></div>
    <form id="chat-form" class="chat-form" novalidate>
      <label class="sr" for="chat-text">Your message</label>
      <textarea id="chat-text" maxlength="1000" placeholder="Write a message to the studio…" rows="2"></textarea>
      <button class="btn btn-primary" id="chat-send" type="submit">Send</button></form>
    <p class="small" style="margin:.6rem 0 0"><button class="btn btn-soft btn-sm" id="refresh" type="button">Refresh order status</button></p>`;
  renderDecision(t);
  startChat(t);
  $("refresh").onclick = async () => {
    try { const s = await getDoc(doc(db, "tracking", t.ref)); if (s.exists()) await show(s.data(), { keepScroll: true }); toast("Order status refreshed.", "info"); }
    catch { toast("Could not refresh. Please try again.", "error"); }
  };
}

function relock(t) {
  if (unsubChat) { unsubChat(); unsubChat = null; }
  forgetKey(t.ref);
  const host = $("secure-area"); if (host) renderLocked(host, t);
  toast("Private messaging for this order was reset. Enter your code to unlock it again.", "info", 7000);
}

/* ----- chat ----- */
function startChat(t) {
  const { db: cdb } = customerServices();
  const log = $("chat-log");
  unsubChat = onSnapshot(
    query(collection(cdb, "threads", t.ref, "messages"), orderBy("createdAt", "asc"), limit(300)),
    (snap) => {
      const near = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
      log.innerHTML = snap.empty
        ? `<p class="muted small">No messages yet. Write to the studio below.</p>`
        : snap.docs.map((d) => {
            const m = d.data({ serverTimestamps: "estimate" });
            const mine = m.from === "customer";
            return `<div class="msg ${mine ? "me" : "them"}"><span class="who">${mine ? "You" : "SKETCHLY studio"}</span><span class="txt">${esc(m.text)}</span><small>${fmtDate(m.createdAt, true)}</small></div>`;
          }).join("");
      if (near || snap.metadata.hasPendingWrites) log.scrollTop = log.scrollHeight;
    },
    (err) => { console.warn("chat listener", err.code || err.message); if (err.code === "permission-denied") relock(t); else log.innerHTML = `<p class="muted small">Messages could not be loaded. Check your connection and press Refresh.</p>`; }
  );
  let last = 0;
  const form = $("chat-form"), box = $("chat-text");
  box.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); } });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = box.value.trim();
    if (!text) return;
    if (Date.now() - last < 1000) return toast("One moment before sending another message.", "info");
    last = Date.now();
    const btn = $("chat-send"); btn.disabled = true;
    try {
      const { auth } = customerServices();
      await addDoc(collection(cdb, "threads", t.ref, "messages"), { from: "customer", text, uid: auth.currentUser.uid, createdAt: serverTimestamp() });
      box.value = "";
      await touchThread(t.ref);
    } catch (err) {
      console.warn(err.code || err.message);
      if (err.code === "permission-denied") relock(t); else toast("Your message could not be sent. Please try again.", "error");
    } finally { btn.disabled = false; }
  });
}

/* Best-effort inbox flag for the studio. Messages themselves never depend on it. */
async function touchThread(ref, extra = {}) {
  try {
    const { db: cdb } = customerServices();
    await setDoc(doc(cdb, "threads", ref), { ref, lastActivityAt: serverTimestamp(), lastFrom: "customer", unreadByAdmin: true, ...extra }, { merge: true });
  } catch (e) { console.warn("thread summary not updated", e.code || e.message); }
}

/* ----- quotation decision ----- */
async function renderDecision(t) {
  const box = $("decision-box"); if (!box) return;
  if (t.quote == null || t.status !== "Price Quoted") { box.innerHTML = ""; return; }
  const ver = Number(t.quoteVersion || 0);
  const { db: cdb } = customerServices();
  let rec = null;
  try { const s = await getDoc(doc(cdb, "threads", t.ref, "decisions", `v${ver}`)); rec = s.exists() ? s.data() : null; }
  catch (e) { if (e.code === "permission-denied") return relock(t); console.warn(e); }
  if (!$("decision-box")) return;
  const cur = t.currency || (await settingsPromise).currency || "";
  if (rec) {
    box.innerHTML = `<div class="price-note" style="margin-top:1rem"><strong>${esc(CHOICE_TEXT[rec.choice] || "Decision recorded")}</strong> (${esc(money(t.quote, cur))}) on ${fmtDate(rec.createdAt, true)}.<br>
      <span class="small" style="font-weight:400">${rec.choice === "lower" ? "The studio will review your request and reply here." : "The studio will confirm this shortly. Press “Refresh order status” to see updates."}</span></div>`;
    return;
  }
  box.innerHTML = `<div class="quote-box"><h4 style="margin-bottom:.3rem">Your quotation: ${esc(money(t.quote, cur))}</h4>
    <p class="small" style="margin-bottom:.8rem">Cash on delivery. Nothing is paid online. What would you like to do?</p>
    <div class="quote-actions">
      <button class="btn btn-primary" type="button" data-d="accept">Accept Quotation</button>
      <button class="btn btn-soft" type="button" data-d="lower">Request Lower Price</button>
      <button class="btn btn-danger" type="button" data-d="cancel">Cancel Order</button></div></div>`;
  box.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => decide(t, b.dataset.d)));
}

async function decide(t, choice) {
  let note = "";
  if (choice === "accept") {
    if (!(await confirmBox(`Accept the quoted price of ${money(t.quote, t.currency || "")}? The studio will start planning your artwork. You pay in cash on delivery.`, "Yes, accept")) ) return;
  } else if (choice === "cancel") {
    if (!(await confirmBox("Cancel this order? The studio will be told straight away.", "Yes, cancel my order", true))) return;
  } else {
    note = await askNote();
    if (note === null) return;
  }
  const btns = document.querySelectorAll("#decision-box button"); btns.forEach((b) => (b.disabled = true));
  try {
    const { db: cdb, auth } = customerServices();
    const ver = Number(t.quoteVersion || 0);
    await setDoc(doc(cdb, "threads", t.ref, "decisions", `v${ver}`), {
      choice, quote: t.quote, quoteVersion: ver, ...(note ? { note } : {}), uid: auth.currentUser.uid, createdAt: serverTimestamp()
    });
    await touchThread(t.ref, { latestDecision: choice, latestDecisionVersion: ver });
    toast("Your decision was sent to the studio.");
    renderDecision(t);
  } catch (err) {
    console.warn(err.code || err.message);
    btns.forEach((b) => (b.disabled = false));
    if (err.code === "permission-denied") {
      toast("This quotation may have changed or already has a decision. Refreshing your order…", "info", 6000);
      try { const s = await getDoc(doc(db, "tracking", t.ref)); if (s.exists()) await show(s.data(), { keepScroll: true }); } catch { /* ignore */ }
    } else toast("Could not send your decision. Please try again.", "error");
  }
}

function askNote() {
  return new Promise((resolve) => {
    let done = false;
    modal({
      title: "Request a lower price",
      html: `<p class="small">Tell the studio what price or budget you had in mind. This is optional.</p><div class="field"><label for="lp-note">Your note</label><textarea id="lp-note" maxlength="500" style="min-height:90px"></textarea></div>`,
      actions: [
        { label: "Back", cls: "btn-soft", onClick: () => { done = true; resolve(null); } },
        { label: "Send request", cls: "btn-primary", onClick: () => { done = true; resolve(document.getElementById("lp-note").value.trim().slice(0, 500)); } }
      ],
      onOpen: (box) => { const obs = new MutationObserver(() => { if (!document.body.contains(box) && !done) { done = true; resolve(null); obs.disconnect(); } }); obs.observe(document.body, { childList: true }); }
    });
  });
}


if (q && /^\d{4}$/.test(new URLSearchParams(location.search).get("v") || "")) { $("last4").value = new URLSearchParams(location.search).get("v"); }
