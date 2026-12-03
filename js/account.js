import { db } from "../firebase/firebase-init.js";
import { collection, getDocs, query, where, doc, updateDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { authReady, logout, ensureProfile, resetPassword, updateName, friendlyError, configured } from "./auth.js";
import { esc, toast, modal, fmtDate } from "./ui.js";
import { STATUSES, STATUS_HELP } from "./data.js";
import { settingsPromise } from "./app.js";
import { startChat, setChatOrders, onChatShown } from "./chat.js";

const $ = (id) => document.getElementById(id);
const secs = (t) => (t && t.seconds) || 0;
const CLOSED = ["Delivered", "Cancelled"];
let user, profile, orders = [], cur = "", myReviews = {};

if (!configured) { $("loading").hidden = true; $("config-warning").hidden = false; }
else init();

async function init() {
  user = await authReady;
  if (!user) return location.replace("login.html?next=account.html");
  try {
    const [p, s] = await Promise.all([ensureProfile(user), settingsPromise]);
    profile = p; cur = s.currency || "";
  } catch (e) { console.error(e); return fatal("We couldn't load your profile. Please refresh and try again."); }
  $("loading").hidden = true; $("dash").hidden = false;
  renderProfile(); startChat(user, profile); await loadOrders();
}
const fatal = (m) => { $("loading").hidden = true; $("fatal").textContent = m; $("fatal").hidden = false; };

const money = (n, c) => (n == null ? "Awaiting your quote" : `${c || cur ? (c || cur) + " " : ""}${Number(n).toLocaleString("en-US")}`);
const first = () => (profile.name || "there").split(" ")[0];

/* ---------- tabs ---------- */
function showTab(id) {
  document.querySelectorAll(".acct-tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === id));
  document.querySelectorAll(".acct-panel").forEach((p) => p.classList.toggle("active", p.id === "t-" + id));
  if (location.hash !== "#" + id) history.replaceState(null, "", "#" + id);
  if (id === "messages") onChatShown();
}
document.querySelectorAll(".acct-tabs button").forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));
document.querySelectorAll("[data-goto]").forEach((b) => (b.onclick = () => showTab(b.dataset.goto)));
const h = location.hash.slice(1); if (["overview", "orders", "history", "messages", "reviews", "profile"].includes(h)) showTab(h);
$("logout-btn").onclick = async () => { await logout(); toast("You have been logged out.", "info"); setTimeout(() => (location.href = "index.html"), 500); };

/* ---------- orders ---------- */
async function loadOrders() {
  $("orders-list").innerHTML = $("history-list").innerHTML = `<div class="loading"><i></i><i></i><i></i></div>`;
  try {
    // Only this customer's own records: Firestore rules reject any query that is not filtered by their uid.
    const snap = await getDocs(query(collection(db, "tracking"), where("uid", "==", user.uid)));
    orders = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => secs(b.createdAt) - secs(a.createdAt));
    renderOrders(); setChatOrders(orders); loadMyReviews();
  } catch (e) {
    console.error(e);
    const m = `<div class="notice err">We couldn't load your orders (${esc(e.code || "error")}). Please refresh in a moment.</div>`;
    $("orders-list").innerHTML = $("history-list").innerHTML = m; $("overview-orders").innerHTML = m;
  }
}
const card = (o) => `<article class="order-card reveal in">
  <div class="oc-top"><div><span class="muted small">Order reference</span><h3>${esc(o.ref || o.id)}</h3></div><span class="badge ${o.status === "Cancelled" ? "cancelled" : ""}">${esc(o.status)}</span></div>
  <div class="info-grid">
    <div><small>Artwork</small>${esc(o.artType ? o.artType + " · " : "")}${esc(o.category)}</div>
    <div><small>Date</small>${fmtDate(o.createdAt)}</div>
    <div><small>Quoted price</small>${o.quote != null ? `<strong>${esc(money(o.quote, o.currency))}</strong>` : '<span class="muted">Awaiting your quote</span>'}</div>
  </div>
  ${o.status === "Price Quoted" && o.quote != null && !o.quoteDecision ? `
    <div class="quote-decision">
      <p>Your custom quote is ready. Please choose whether to accept it.</p>
      <button class="btn btn-primary btn-sm" type="button" data-quote-decision="accepted" data-order="${esc(o.id)}">Accept Quote</button>
      <button class="btn btn-soft btn-sm" type="button" data-quote-decision="rejected" data-order="${esc(o.id)}">Reject Quote</button>
    </div>
  ` : ""}
  ${o.quoteDecision ? `<p class="small">Your decision: <strong>${o.quoteDecision === "accepted" ? "Quote Accepted" : "Quote Rejected"}</strong></p>` : ""}
  <button class="btn btn-soft btn-sm" type="button" data-view="${esc(o.id)}">View status &amp; updates</button>
</article>`;
const emptyBox = (t, cta) => `<div class="empty"><div class="big">♡</div><h3>${t}</h3>${cta ? '<a class="btn btn-primary" href="order.html">Order your artwork</a>' : ""}</div>`;

function renderOrders() {
  const active = orders.filter((o) => !CLOSED.includes(o.status)), done = orders.filter((o) => CLOSED.includes(o.status));
  const waiting = orders.filter((o) => o.quote == null && !CLOSED.includes(o.status)).length;
  $("stats").innerHTML = [["Active orders", active.length], ["Awaiting a quote", waiting], ["Delivered", orders.filter((o) => o.status === "Delivered").length]].map(([l, n]) => `<div class="stat"><b>${n}</b><span>${l}</span></div>`).join("");
  $("overview-orders").innerHTML = orders.length ? card(orders[0]) : emptyBox("You haven't placed an order with this account yet.", true);
  $("orders-list").innerHTML = active.length ? active.map(card).join("") : emptyBox("No active orders right now.", true);
  $("history-list").innerHTML = done.length ? done.map(card).join("") : emptyBox("Your delivered and cancelled orders will appear here.", false);
  document.querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => view(orders.find((o) => o.id === b.dataset.view))));
document.querySelectorAll("[data-quote-decision]").forEach((b) => {
  b.onclick = async () => {
    const o = orders.find((x) => x.id === b.dataset.order);
    if (!o || o.quoteDecision || o.status !== "Price Quoted") return;

    const decision = b.dataset.quoteDecision;
    const label = decision === "accepted" ? "accept" : "reject";
    if (!confirm(`Are you sure you want to ${label} this quote?`)) return;

    b.disabled = true;

    try {
      await updateDoc(doc(db, "tracking", o.id), {
        quoteDecision: decision,
        quoteDecisionAt: serverTimestamp()
      });

      o.quoteDecision = decision;
      renderOrders();
      toast(`Quote ${decision} successfully.`);
    } catch (e) {
      console.error(e);
      b.disabled = false;
      toast("Could not save your decision. Please try again.", "error");
    }
  };
});
}


function view(o) {
  const idx = STATUSES.indexOf(o.status), cancelled = o.status === "Cancelled";
  const ups = [...(o.updates || [])].reverse();
  const m = modal({
    title: o.ref || o.id, wide: true,
    html: `<span class="badge ${cancelled ? "cancelled" : ""}">${esc(o.status)}</span><p style="margin-top:.7rem">${esc(STATUS_HELP[o.status] || "")}</p>
    ${cancelled ? "" : `<div class="progress-steps" role="img" aria-label="Step ${idx + 1} of 8">${STATUSES.slice(0, 8).map((_, i) => `<i class="${i <= idx ? "on" : ""}"></i>`).join("")}</div>`}
    <div class="info-grid"><div><small>Artwork</small>${esc(o.artType || "")} ${esc(o.category)}</div><div><small>Submitted</small>${fmtDate(o.createdAt)}</div><div><small>Quoted price</small>${o.quote != null ? `<strong>${esc(money(o.quote, o.currency))}</strong>` : "Not quoted yet"}</div><div><small>Payment</small>Cash on delivery</div></div>
    <p class="small">${o.quote != null ? "Payment is collected in cash when your artwork is delivered or handed over." : "Every artwork is unique. We will confirm your custom price after reviewing your request."}</p>
    <h4>Order updates</h4><ul class="timeline">${ups.map((u) => `<li><strong>${esc(u.status)}</strong> <span class="muted small">· ${fmtDate(u.at, true)}</span>${u.note ? "<br>" + esc(u.note) : ""}</li>`).join("")}</ul>
    ${o.status === "Delivered" ? `<p style="margin-top:1rem"><button class="btn btn-primary btn-sm" type="button" data-open-reviews>Review this artwork</button></p>` : ""}`,
    actions: [{ label: "Close", cls: "btn-soft" }]
  });
  m.el.querySelector("[data-open-reviews]")?.addEventListener("click", () => { m.close(); showTab("reviews"); });
}

/* ---------- reviews ---------- */
/* One review per order: the review document id is the order reference, so a second submission is rejected by the
   security rules. Rules also require a signed-in owner of a Delivered order. New reviews start as "pending";
   only the admin can approve (publish), reject or delete them. */
const stars = (n) => `<span class="stars" style="color:var(--blush);letter-spacing:.12em" aria-label="${n} out of 5 stars">${"★".repeat(n || 0)}${"☆".repeat(5 - (n || 0))}</span>`;
const reviewState = (r) => (r.published ? ["Approved & published", ""] : r.status === "rejected" ? ["Not approved", "cancelled"] : ["Pending approval", "pending"]);

async function loadMyReviews() {
  $("rev-eligible").innerHTML = $("rev-mine").innerHTML = `<div class="loading"><i></i><i></i><i></i></div>`;
  try {
    // rules only allow this query when it is filtered to the signed-in customer's own uid
    const snap = await getDocs(query(collection(db, "reviews"), where("uid", "==", user.uid)));
    myReviews = Object.fromEntries(snap.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));
    renderMyReviews();
  } catch (e) {
    console.error(e);
    $("rev-eligible").innerHTML = $("rev-mine").innerHTML = `<div class="notice err">We couldn't load your reviews (${esc(e.code || "error")}). Please refresh in a moment.</div>`;
  }
}
function renderMyReviews() {
  const delivered = orders.filter((o) => o.status === "Delivered");
  const eligible = delivered.filter((o) => !myReviews[o.ref || o.id]);
  $("rev-eligible").innerHTML = eligible.length ? eligible.map((o) => `<article class="order-card">
    <div class="oc-top"><div><span class="muted small">Delivered order</span><h3>${esc(o.ref || o.id)}</h3></div><span class="badge">Delivered</span></div>
    <div class="info-grid"><div><small>Artwork</small>${esc(o.artType ? o.artType + " · " : "")}${esc(o.category)}</div><div><small>Date</small>${fmtDate(o.createdAt)}</div></div>
    <button class="btn btn-primary btn-sm" type="button" data-write-review="${esc(o.ref || o.id)}">Write a review</button></article>`).join("")
    : emptyBox(delivered.length ? "You have reviewed all your delivered orders. Thank you!" : "Orders you can review will appear here once they are delivered.", false);
  const mine = Object.values(myReviews).sort((a, b) => secs(b.createdAt) - secs(a.createdAt));
  $("rev-mine").innerHTML = mine.length ? mine.map((r) => { const [label, cls] = reviewState(r); return `<article class="order-card">
    <div class="oc-top"><div>${stars(r.rating)}<br><span class="muted small">Order ${esc(r.orderRef || r.id)} · ${fmtDate(r.createdAt)}</span></div><span class="badge ${cls}" ${cls === "pending" ? 'style="background:var(--taupe)"' : ""}>${label}</span></div>
    <p style="margin:.7rem 0 0">${esc(r.text)}</p></article>`; }).join("")
    : emptyBox("You haven't written any reviews yet.", false);
  document.querySelectorAll("[data-write-review]").forEach((b) => (b.onclick = () => reviewDialog(orders.find((o) => (o.ref || o.id) === b.dataset.writeReview))));
}
function reviewDialog(o) {
  if (!o || o.status !== "Delivered") return;
  const ref = o.ref || o.id;
  modal({ title: `Review order ${ref}`, html: `<div class="field"><span class="lbl" id="rl">Your rating</span><div class="stars-in" role="radiogroup" aria-labelledby="rl">${[5, 4, 3, 2, 1].map((n) => `<input type="radio" id="rv-st${n}" name="rv-rating" value="${n}"><label for="rv-st${n}" title="${n} star${n > 1 ? "s" : ""}" aria-label="${n} star${n > 1 ? "s" : ""}">★</label>`).join("")}</div></div>
    <div class="field"><label for="rv-name">Name shown with your review</label><input id="rv-name" type="text" maxlength="60" value="${esc(profile.name || "")}"></div>
    <div class="field" style="margin:0"><label for="rv-text">Your review</label><textarea id="rv-text" maxlength="800" style="min-height:110px"></textarea></div>
    <p class="small muted">It will be shown on the website only after the studio approves it. You can't edit it afterwards.</p>`,
    actions: [{ label: "Cancel", cls: "btn-soft" }, { label: "Submit review", cls: "btn-primary", onClick: async (close, btn) => {
      const rating = +(document.querySelector("input[name=rv-rating]:checked")?.value || 0), name = document.getElementById("rv-name").value.trim(), text = document.getElementById("rv-text").value.trim();
      if (!rating) { toast("Please choose a star rating.", "error"); return false; }
      if (name.length < 2) { toast("Please enter your name (at least 2 characters).", "error"); return false; }
      if (text.length < 5) { toast("Please write at least a short review (5 characters).", "error"); return false; }
      btn.disabled = true;
      try {
        await setDoc(doc(db, "reviews", ref), { name, text, rating, orderRef: ref, uid: user.uid, published: false, status: "pending", createdAt: serverTimestamp() });
        toast("Thank you! Your review was sent and is waiting for approval.");
        await loadMyReviews();
      } catch (e) {
        console.error(e); btn.disabled = false;
        toast(e.code === "permission-denied" ? "This review could not be saved. You may have already reviewed this order, or it isn't marked Delivered yet." : "Could not send your review. Please try again.", "error", 7000);
        return false;
      }
    } }] });
}

/* ---------- profile ---------- */
function renderProfile() {
  $("welcome").textContent = `Welcome back, ${first()}!`;
  $("p-name").value = profile.name || ""; $("p-email").value = profile.email || user.email || "";
  $("p-since").textContent = fmtDate(profile.createdAt || user.metadata?.creationTime) || "-";
}
$("profile-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("p-name").value.trim(), f = $("p-name").closest(".field");
  f.classList.toggle("invalid", name.length < 2);
  if (name.length < 2) return;
  const b = $("p-save"); b.disabled = true;
  try {
    await updateDoc(doc(db, "customers", user.uid), { name, updatedAt: serverTimestamp() });
    try { await updateName(user, name); } catch {}
    profile.name = name; renderProfile(); toast("Profile updated.");
  } catch (err) { console.error(err); toast("Could not save your profile. Please try again.", "error"); }
  finally { b.disabled = false; }
});
$("p-reset").onclick = async () => {
  try { await resetPassword(user.email); toast("Password reset link sent to your email.", "success", 7000); }
  catch (err) { toast(friendlyError(err), "error"); }
};