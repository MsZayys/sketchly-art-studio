import { db, auth, configured } from "../firebase/firebase-init.js";
import { ADMIN_EMAIL } from "../firebase/firebase-config.js";
import { signInWithEmailAndPassword, onAuthStateChanged, signOut, sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp, arrayUnion } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { esc, toast, modal, confirmBox, fmtDate, compressImage, debounce } from "../js/ui.js";
import { startAdminChat } from "./admin-chat.js";
import { CATEGORIES, catById, STATUSES, DEFAULT_FAQS } from "../js/data.js";

const $ = (id) => document.getElementById(id);
const secs = (t) => (t && t.seconds) || 0;
const state = { orders: [], settings: {}, gallery: [], reviews: [], faqs: [], contactMessages: [] };
let loaded = false;

/* ---------- auth ---------- */
if (!configured) { $("cfg").hidden = false; $("login-btn").disabled = true; }
const showErr = (m) => { const e = $("login-err"); e.textContent = m; e.style.display = m ? "block" : "none"; };
$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault(); showErr("");
  const email = $("email").value.trim(), pw = $("password").value;
  if (!email || !pw) return showErr("Enter your email and password.");
  const b = $("login-btn"); b.disabled = true; b.textContent = "Signing in…";
  try { await signInWithEmailAndPassword(auth, email, pw); }
  catch (err) {
    const bad = ["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-email"].includes(err.code);
    showErr(bad ? "That email or password is not correct." : err.code === "auth/too-many-requests" ? "Too many attempts. Please wait a few minutes and try again." : "Could not sign in. Check your connection and try again.");
  } finally { b.disabled = false; b.textContent = "Sign in"; }
});
$("forgot").onclick = async () => {
  const email = $("email").value.trim();
  if (!email) return showErr("Type your email above, then press Forgot password.");
  try { await sendPasswordResetEmail(auth, email); toast("If that account exists, a reset email is on its way."); } catch { toast("Could not send the reset email.", "error"); }
};
$("signout").onclick = () => signOut(auth);

const deny = () => { $("dash").hidden = true; $("login").hidden = false; loaded = false; showErr("This area is only for the studio's admin account. Sign in with the admin email below."); };
if (configured) onAuthStateChanged(auth, async (user) => {
  if (!user) { $("dash").hidden = true; $("login").hidden = false; loaded = false; return; }
  // Gate 1: the one allowed admin email. Gate 2: an /admins/{uid} document. (Rules enforce both too.)
  if ((user.email || "").toLowerCase() !== ADMIN_EMAIL.toLowerCase()) return deny();
  try {
    const a = await getDoc(doc(db, "admins", user.uid));
    if (!a.exists()) return deny();
  } catch { return deny(); }
  showErr(""); $("login").hidden = true; $("dash").hidden = false; $("who").textContent = user.email;
  if (!loaded) { loaded = true; await loadAll(); }
});

/* ---------- tabs ---------- */
document.querySelectorAll(".a-tabs button").forEach((b) => (b.onclick = () => {
  document.querySelectorAll(".a-tabs button").forEach((x) => x.setAttribute("aria-selected", x === b));
  document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("active", p.id === "p-" + b.dataset.tab));
}));

async function loadAll() {
  startAdminChat();
  await Promise.all([loadSettings(), loadOrders(), loadGallery(), loadReviews(), loadFaqs(), loadContactMessages()]);
}
const fail = (what) => (e) => { console.error(what, e); toast(`Could not load ${what}: ${e.code || e.message}`, "error", 7000); };

/* ---------- orders ---------- */
$("o-status").innerHTML = `<option value="">All statuses</option>` + STATUSES.map((s) => `<option>${s}</option>`).join("");
async function loadOrders() {
  try {
    const [ordersSnap, trackingSnap] = await Promise.all([
      getDocs(collection(db, "orders")),
      getDocs(collection(db, "tracking"))
    ]);

    const trackingMap = new Map(
      trackingSnap.docs.map((d) => [d.id, d.data()])
    );

    state.orders = ordersSnap.docs.map((d) => {
      const order = { id: d.id, ...d.data() };
      const tracking = trackingMap.get(d.id) || {};

      return {
        ...order,
        quoteDecision: tracking.quoteDecision || null,
        quoteDecisionAt: tracking.quoteDecisionAt || null
      };
    });

    renderStats();
    renderOrders();
  } catch (e) {
    fail("orders")(e);
  }
}
const money = (n) => (n == null ? "-" : `${state.settings.currency || ""} ${Number(n).toLocaleString("en-US")}`.trim());
function renderStats() {
  const o = state.orders, c = (f) => o.filter(f).length;
  const stats = [["Total orders", o.length], ["New orders", c((x) => x.status === "Request Received")], ["Pending quotations", c((x) => x.quote == null && x.status !== "Cancelled" && x.status !== "Delivered")], ["Accepted", c((x) => x.status === "Accepted")], ["In progress", c((x) => x.status === "In Progress")], ["Completed", c((x) => ["Artwork Completed", "Ready for Delivery"].includes(x.status))], ["Delivered", c((x) => x.status === "Delivered")]];
  $("stats").innerHTML = stats.map(([l, n]) => `<div class="stat"><b>${n}</b><span>${l}</span></div>`).join("");
  const rec = [...o].sort((a, b) => secs(b.createdAt) - secs(a.createdAt)).slice(0, 5);
  $("recent").innerHTML = rec.length ? rec.map(rowHTML).join("") : `<div class="empty"><div class="big">♡</div><p>No orders yet. New requests will appear here.</p></div>`;
  wireRows($("recent"));
}
const rowHTML = (o) => `<button class="orow ${o.status === "Request Received" ? "new" : ""}" type="button" data-id="${esc(o.id)}"><b>${esc(o.ref)}</b><span>${esc(o.name)}</span><span>${esc(o.categoryName)}</span><span class="muted small">${fmtDate(o.createdAt)}</span><span><span class="badge ${o.status === "Cancelled" ? "cancelled" : ""}">${esc(o.status)}</span></span></button>`;
function wireRows(h) { h.querySelectorAll(".orow").forEach((r) => (r.onclick = () => openOrder(r.dataset.id))); }
function renderOrders() {
  const q = $("o-search").value.trim().toLowerCase(), st = $("o-status").value, asc = $("o-sort").value === "old";
  let list = state.orders.filter((o) => (!st || o.status === st) && (!q || [o.ref, o.name, o.phone, o.categoryName, o.email].join(" ").toLowerCase().includes(q)));
  list.sort((a, b) => (asc ? 1 : -1) * (secs(a.createdAt) - secs(b.createdAt)));
  $("olist").innerHTML = list.length ? list.map(rowHTML).join("") : `<div class="empty"><div class="big">✦</div><p>${state.orders.length ? "No orders match your search." : "No orders yet."}</p></div>`;
  wireRows($("olist"));
}
$("o-search").addEventListener("input", debounce(renderOrders, 150)); $("o-status").onchange = renderOrders; $("o-sort").onchange = renderOrders;
$("o-refresh").onclick = async () => { await loadOrders(); toast("Orders refreshed.", "info"); };

async function openOrder(id) {
  const o = state.orders.find((x) => x.id === id); if (!o) return;
  const m = modal({
    title: o.ref, wide: true,
    html: `<span class="badge ${o.status === "Cancelled" ? "cancelled" : ""}">${esc(o.status)}</span>
    <h4 style="margin-top:1rem">Customer &amp; artwork</h4>
    <dl class="dl"><dt>Name</dt><dd>${esc(o.name)}</dd><dt>Contact number</dt><dd><a href="tel:${esc(o.phone)}">${esc(o.phone)}</a></dd><dt>Email</dt><dd>${esc(o.email) || "-"}</dd>
    <dt>Submitted</dt><dd>${fmtDate(o.createdAt, true)}</dd><dt>Category</dt><dd>${esc(o.categoryName)}</dd><dt>Type</dt><dd>${esc(o.artType)}</dd><dt>Size</dt><dd>${esc(o.size)}</dd>
    <dt>Colours</dt><dd>${esc(o.colours) || "-"}</dd><dt>Quantity</dt><dd>${o.quantity}</dd><dt>Instructions</dt><dd>${esc(o.instructions) || "-"}</dd>
    <dt>Delivery</dt><dd>${esc(o.delivery)}${o.deliveryArea ? " · " + esc(o.deliveryArea) : ""}</dd><dt>Placed by</dt><dd>${o.uid ? "Signed-in customer account (" + esc(o.uid) + ")" : "Guest checkout"}</dd><dt>Payment</dt><dd>Cash on delivery (not marked paid automatically)</dd></dl>
    <h4>Reference images (private)</h4><div class="ref-imgs" id="o-imgs"><span class="muted small">Loading images…</span></div>
    <h4>Customer Quote Decision</h4>
<p>
  ${o.quoteDecision === "accepted"
    ? "Quote Accepted"
    : o.quoteDecision === "rejected"
      ? "Quote Rejected"
      : "No decision yet"}
  ${o.quoteDecisionAt ? ` · ${fmtDate(o.quoteDecisionAt, true)}` : ""}
</p>
    <h4>Quotation &amp; status</h4>
    <div class="row2"><div class="field"><label for="o-quote">Quoted price (${esc(state.settings.currency || "number only")})</label><input id="o-quote" type="number" min="0" step="1" inputmode="numeric" value="${o.quote ?? ""}"></div>
    <div class="field"><label for="o-st">Status</label><select id="o-st">${STATUSES.map((s) => `<option ${s === o.status ? "selected" : ""}>${s}</option>`).join("")}</select></div></div>
    <div class="field"><label for="o-msg">Message to customer <span class="opt">(shown on their tracking page)</span></label><textarea id="o-msg" maxlength="400" style="min-height:70px"></textarea></div>
    <div class="field"><label for="o-notes">Internal notes <span class="opt">(private)</span></label><textarea id="o-notes" maxlength="2000" style="min-height:90px">${esc(o.adminNotes || "")}</textarea></div>
    <h4>History</h4><ul class="hist">${[...(o.history || [])].reverse().map((h) => `<li><strong>${esc(h.status)}</strong> <span class="muted small">· ${fmtDate(h.at, true)}</span>${h.note ? "<br>" + esc(h.note) : ""}</li>`).join("")}</ul>`,
    actions: [
      { label: "Delete order", cls: "btn-danger", onClick: async (close) => { if (await confirmBox(`Permanently delete ${o.ref}, its images and its tracking record? This cannot be undone.`, "Delete forever", true)) { await removeOrder(o); } else return false; } },
      { label: "Cancel order", cls: "btn-soft", onClick: async () => { if (o.status === "Cancelled") { toast("This order is already cancelled.", "info"); return false; } if (!(await confirmBox(`Cancel order ${o.ref}? The customer will see it as Cancelled.`, "Cancel order", true))) return false; return saveOrder(o, { forceStatus: "Cancelled" }); } },
      { label: "Save changes", cls: "btn-primary", onClick: () => saveOrder(o, {}) }
    ]
  });
  try {
    const snap = await getDocs(collection(db, "orders", id, "images"));
    const imgs = snap.docs.sort((a, b) => +a.id - +b.id).map((d) => d.data());
    const h = m.el.querySelector("#o-imgs"); if (!h) return;
    h.innerHTML = imgs.length ? imgs.map((im, i) => `<a href="${im.data}" download="${esc(o.ref)}-${i + 1}.jpg" title="Download ${esc(im.name)}"><img src="${im.data}" alt="Reference ${i + 1}"></a>`).join("") : `<span class="muted small">No images were uploaded${o.imageCount ? " (" + o.imageCount + " expected - upload may have failed)" : ""}.</span>`;
    h.querySelectorAll("a").forEach((a) => a.addEventListener("click", (e) => { if (e.detail) { e.preventDefault(); modal({ title: "Reference image", html: `<img src="${a.href}" alt="Reference" style="max-height:70vh;margin:auto;border-radius:12px">`, actions: [{ label: "Close", cls: "btn-soft" }] }); } }));
  } catch (e) { const h = m.el.querySelector("#o-imgs"); if (h) h.innerHTML = `<span class="notice err">Could not load images: ${esc(e.code || e.message)}</span>`; }
}

async function saveOrder(o, { forceStatus }) {
  const qv = document.getElementById("o-quote").value.trim();
  const quote = qv === "" ? null : Number(qv);
  if (quote !== null && (!Number.isFinite(quote) || quote < 0)) { toast("Enter a valid price (0 or more).", "error"); return false; }
  let status = forceStatus || document.getElementById("o-st").value;
  if (!forceStatus && quote !== null && quote !== o.quote && STATUSES.indexOf(status) < 2) status = "Price Quoted";
  const msg = document.getElementById("o-msg").value.trim();
  const notes = document.getElementById("o-notes").value.trim();
  const quoteChanged = quote !== (o.quote ?? null), statusChanged = status !== o.status;
  const note = forceStatus ? msg || "Your order was cancelled." : msg || (quoteChanged && quote !== null ? "Your custom price has been confirmed." : "");
  const entry = statusChanged || note || quoteChanged ? { status, note, at: new Date().toISOString() } : null;
  try {
    const b = writeBatch(db);
    b.update(doc(db, "orders", o.id), { status, quote, adminNotes: notes, updatedAt: serverTimestamp(), ...(entry ? { history: arrayUnion(entry) } : {}) });
    b.update(doc(db, "tracking", o.id), { status, quote, currency: state.settings.currency || "", ...(entry ? { updates: arrayUnion(entry) } : {}) });
    await b.commit();
    toast(`Saved ${o.ref}.`);
    await loadOrders();
  } catch (e) { console.error(e); toast(`Could not save: ${e.code || e.message}`, "error", 7000); return false; }
}
async function removeOrder(o) {
  try {
    const imgs = await getDocs(collection(db, "orders", o.id, "images"));
    const b = writeBatch(db);
    imgs.docs.forEach((d) => b.delete(d.ref));
    b.delete(doc(db, "orders", o.id)); b.delete(doc(db, "tracking", o.id));
    await b.commit(); toast(`Deleted ${o.ref}.`, "info"); await loadOrders();
  } catch (e) { console.error(e); toast(`Could not delete: ${e.code || e.message}`, "error", 7000); }
}
/* ---------- contact messages ---------- */
async function loadContactMessages() {
  try {
    const snap = await getDocs(collection(db, "contactMessages"));

    state.contactMessages = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => secs(b.createdAt) - secs(a.createdAt));

    renderContactMessages();
  } catch (e) {
    fail("contact messages")(e);
  }
}


function renderContactMessages() {
  const list = state.contactMessages;

  $("cm-list").innerHTML = list.length
    ? list.map((m) => `
      <div class="aitem">
        <div style="flex:1;min-width:220px">
          <span class="pill ${m.status === "read" ? "on" : ""}">
            ${m.status === "read" ? "Read" : "New"}
          </span>
          <strong>${esc(m.subject || "General enquiry")}</strong>
          <p class="muted small">
            ${esc(m.name)} · ${esc(m.email)}
            · ${fmtDate(m.createdAt, true)}
          </p>
          ${m.orderRef ? `<p class="small">Order reference: ${esc(m.orderRef)}</p>` : ""}
          <p style="white-space:pre-wrap;margin:.5rem 0">${esc(m.message)}</p>
          <div class="acts">
            ${m.status !== "read" ? `<button class="btn btn-soft btn-sm" data-cm-read="${esc(m.id)}">Mark as Read</button>` : ""}
            <button class="btn btn-danger btn-sm" data-cm-delete="${esc(m.id)}">Delete</button>
          </div>
        </div>
      </div>
    `).join("")
    : `<div class="empty"><div class="big">✉</div><p>No contact messages yet.</p></div>`;

  $("cm-list").querySelectorAll("[data-cm-read]").forEach((b) => {
    b.onclick = async () => {
      try {
        await updateDoc(doc(db, "contactMessages", b.dataset.cmRead), {
          status: "read"
        });
        toast("Message marked as read.");
        await loadContactMessages();
      } catch (e) {
        toast("Could not update: " + (e.code || e.message), "error");
      }
    };
  });

  $("cm-list").querySelectorAll("[data-cm-delete]").forEach((b) => {
    b.onclick = async () => {
      if (!(await confirmBox("Permanently delete this contact message?", "Delete", true))) return;
      try {
        await deleteDoc(doc(db, "contactMessages", b.dataset.cmDelete));
        toast("Contact message deleted.", "info");
        await loadContactMessages();
      } catch (e) {
        toast("Could not delete: " + (e.code || e.message), "error");
      }
    };
  });
}

$("cm-refresh").onclick = async () => {
  await loadContactMessages();
  toast("Contact messages refreshed.", "info");
};
/* ---------- gallery ---------- */
$("g-cat").innerHTML = CATEGORIES.map((c) => `<option value="${c.id}">${c.name}</option>`).join("");
async function loadGallery() {
  try { const s = await getDocs(collection(db, "gallery")); state.gallery = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => secs(b.createdAt) - secs(a.createdAt)); renderGallery(); } catch (e) { fail("gallery")(e); }
}
function renderGallery() {
  $("g-list").innerHTML = state.gallery.length ? `<div class="agrid">${state.gallery.map((g) => `<div class="acard"><img src="${g.image}" alt="${esc(g.title)}" loading="lazy"><div class="b"><strong>${esc(g.title)}</strong><span class="muted small">${esc(catById(g.category)?.name || "")}</span><span class="pill ${g.published ? "on" : ""}">${g.published ? "Published" : "Hidden"}</span>
    <div class="acts"><button class="btn btn-soft btn-sm" data-pub="${g.id}">${g.published ? "Unpublish" : "Publish"}</button><button class="btn btn-soft btn-sm" data-edit="${g.id}">Edit</button><button class="btn btn-danger btn-sm" data-del="${g.id}">Delete</button></div></div></div>`).join("")}</div>` : `<div class="empty"><div class="big">✦</div><p>No artworks uploaded yet. Add your first piece above.</p></div>`;
  $("g-list").querySelectorAll("[data-pub]").forEach((b) => (b.onclick = async () => { const g = state.gallery.find((x) => x.id === b.dataset.pub); try { await updateDoc(doc(db, "gallery", g.id), { published: !g.published }); toast(g.published ? "Unpublished." : "Published."); loadGallery(); } catch (e) { toast("Could not update: " + (e.code || e.message), "error"); } }));
  $("g-list").querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => { const g = state.gallery.find((x) => x.id === b.dataset.del); if (await confirmBox(`Delete “${g.title}” from the gallery?`, "Delete", true)) { try { await deleteDoc(doc(db, "gallery", g.id)); toast("Artwork deleted.", "info"); loadGallery(); } catch (e) { toast("Could not delete: " + (e.code || e.message), "error"); } } }));
  $("g-list").querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => editArt(state.gallery.find((x) => x.id === b.dataset.edit))));
}
function editArt(g) {
  modal({ title: "Edit artwork", html: `<div class="field"><label for="e-t">Title</label><input id="e-t" type="text" maxlength="80" value="${esc(g.title)}"></div><div class="field"><label for="e-c">Category</label><select id="e-c">${CATEGORIES.map((c) => `<option value="${c.id}" ${c.id === g.category ? "selected" : ""}>${c.name}</option>`).join("")}</select></div><div class="field"><label for="e-d">Description</label><textarea id="e-d" maxlength="400" style="min-height:90px">${esc(g.description || "")}</textarea></div>`,
    actions: [{ label: "Cancel", cls: "btn-soft" }, { label: "Save", cls: "btn-primary", onClick: async () => { const title = document.getElementById("e-t").value.trim(); if (!title) { toast("Title is required.", "error"); return false; } try { await updateDoc(doc(db, "gallery", g.id), { title, category: document.getElementById("e-c").value, description: document.getElementById("e-d").value.trim() }); toast("Artwork updated."); loadGallery(); } catch (e) { toast("Could not save: " + (e.code || e.message), "error"); return false; } } }] });
}
$("g-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = $("g-title").value.trim(), file = $("g-file").files[0];
  if (!title) return toast("Please enter a title.", "error");
  if (!file) return toast("Please choose an image.", "error");
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return toast("Only JPG, PNG or WebP images are allowed.", "error");
  if (file.size > 10 * 1048576) return toast("That image is larger than 10 MB.", "error");
  const b = $("g-btn"); b.disabled = true; b.textContent = "Uploading…";
  try {
    const image = await compressImage(file, { maxDim: 1200, maxChars: 650000 });
    await addDoc(collection(db, "gallery"), { title, description: $("g-desc").value.trim(), category: $("g-cat").value, image, published: $("g-pub").checked, createdAt: serverTimestamp() });
    toast("Artwork uploaded."); $("g-form").reset(); $("g-pub").checked = true; loadGallery();
  } catch (err) { toast(err.message || "Upload failed.", "error", 7000); } finally { b.disabled = false; b.textContent = "Upload artwork"; }
});

/* ---------- reviews ---------- */
async function loadReviews() {
  try { const s = await getDocs(collection(db, "reviews")); state.reviews = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => secs(b.createdAt) - secs(a.createdAt)); renderReviews(); } catch (e) { fail("reviews")(e); }
}
function renderReviews() {
  const isRejected = (r) => !r.published && r.status === "rejected";
  const pending = state.reviews.filter((r) => !r.published && !isRejected(r));
  const published = state.reviews.filter((r) => r.published);
  const rejected = state.reviews.filter(isRejected);
  const card = (r, btns) => `<div class="aitem"><div><span class="pill ${r.published ? "on" : ""}">${r.published ? "Published" : isRejected(r) ? "Rejected" : "Pending approval"}</span> <span style="color:var(--blush)">${"★".repeat(r.rating || 0)}${"☆".repeat(5 - (r.rating || 0))}</span><br><strong>${esc(r.name)}</strong> <span class="muted small">${fmtDate(r.createdAt)}${r.orderRef ? " · Order " + esc(r.orderRef) : ""}${r.uid ? " · customer account" : " · added by admin"}</span><p style="margin:.3rem 0 0">${esc(r.text)}</p></div><div class="acts">${btns}</div></div>`;
  const group = (title, list, btnsFor) => (list.length ? `<h3 style="margin:1.2rem 0 .5rem">${title} (${list.length})</h3>` + list.map((r) => card(r, btnsFor(r))).join("") : "");
  const del = (r) => `<button class="btn btn-danger btn-sm" data-rd="${r.id}">Delete</button>`;
  $("r-list").innerHTML = state.reviews.length
    ? group("Pending approval", pending, (r) => `<button class="btn btn-primary btn-sm" data-ra="${r.id}">Approve &amp; publish</button><button class="btn btn-soft btn-sm" data-rj="${r.id}">Reject</button>${del(r)}`)
      + group("Published", published, (r) => `<button class="btn btn-soft btn-sm" data-ru="${r.id}">Unpublish</button>${del(r)}`)
      + group("Rejected", rejected, (r) => `<button class="btn btn-soft btn-sm" data-ra="${r.id}">Approve &amp; publish</button>${del(r)}`)
    : `<div class="empty"><div class="big">♡</div><p>No reviews yet.</p></div>`;
  if (!pending.length && state.reviews.length) $("r-list").insertAdjacentHTML("afterbegin", `<p class="muted small">No reviews are waiting for approval.</p>`);
  const find = (id) => state.reviews.find((x) => x.id === id);
  const setState = async (id, patch, okMsg) => { try { await updateDoc(doc(db, "reviews", id), patch); toast(okMsg); loadReviews(); } catch (e) { toast("Could not update the review: " + (e.code || e.message), "error"); } };
  $("r-list").querySelectorAll("[data-ra]").forEach((b) => (b.onclick = () => setState(b.dataset.ra, { published: true, status: "approved" }, "Review approved and published.")));
  $("r-list").querySelectorAll("[data-ru]").forEach((b) => (b.onclick = () => setState(b.dataset.ru, { published: false, status: "pending" }, "Review unpublished (back to pending).")));
  $("r-list").querySelectorAll("[data-rj]").forEach((b) => (b.onclick = async () => { if (await confirmBox(`Reject the review from ${find(b.dataset.rj)?.name || "this customer"}? It will not be shown on the website.`, "Reject", true)) setState(b.dataset.rj, { published: false, status: "rejected" }, "Review rejected."); }));
  $("r-list").querySelectorAll("[data-rd]").forEach((b) => (b.onclick = async () => { if (await confirmBox("Delete this review permanently?", "Delete", true)) { try { await deleteDoc(doc(db, "reviews", b.dataset.rd)); toast("Review deleted.", "info"); loadReviews(); } catch (e) { toast("Could not delete: " + (e.code || e.message), "error"); } } }));
}
$("r-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("r-name").value.trim(), text = $("r-text").value.trim();
  if (name.length < 2 || text.length < 5) return toast("Add the customer's name and review text.", "error");
  try { await addDoc(collection(db, "reviews"), { name, text, rating: +$("r-rating").value, published: true, status: "approved", createdAt: serverTimestamp() }); toast("Review added."); $("r-form").reset(); loadReviews(); } catch (err) { toast("Could not add: " + (err.code || err.message), "error"); }
});

/* ---------- FAQ ---------- */
async function loadFaqs() {
  try { const s = await getDocs(collection(db, "faqs")); state.faqs = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.order ?? 99) - (b.order ?? 99)); renderFaqs(); } catch (e) { fail("FAQs")(e); }
}
function renderFaqs() {
  $("f-seed").hidden = state.faqs.length > 0;
  $("f-list").innerHTML = state.faqs.length ? state.faqs.map((f) => `<div class="aitem"><div style="flex:1;min-width:220px"><strong>${esc(f.q)}</strong><p style="margin:.3rem 0 0">${esc(f.a)}</p></div><div class="acts"><button class="btn btn-soft btn-sm" data-fe="${f.id}">Edit</button><button class="btn btn-danger btn-sm" data-fd="${f.id}">Delete</button></div></div>`).join("") : `<div class="empty"><p>No custom FAQs yet. The website is showing its built-in defaults. Add your own, or load the defaults to edit them.</p></div>`;
  $("f-list").querySelectorAll("[data-fe]").forEach((b) => (b.onclick = () => editFaq(state.faqs.find((x) => x.id === b.dataset.fe))));
  $("f-list").querySelectorAll("[data-fd]").forEach((b) => (b.onclick = async () => { if (await confirmBox("Delete this question?", "Delete", true)) { try { await deleteDoc(doc(db, "faqs", b.dataset.fd)); toast("Question deleted.", "info"); loadFaqs(); } catch (e) { toast("Could not delete: " + (e.code || e.message), "error"); } } }));
}
function editFaq(f) {
  const isNew = !f;
  modal({ title: isNew ? "Add a question" : "Edit question", html: `<div class="field"><label for="f-q">Question</label><input id="f-q" type="text" maxlength="200" value="${esc(f?.q || "")}"></div><div class="field"><label for="f-a">Answer</label><textarea id="f-a" maxlength="1200">${esc(f?.a || "")}</textarea></div><div class="field"><label for="f-o">Position (1 = first)</label><input id="f-o" type="number" min="1" max="99" value="${f?.order ?? state.faqs.length + 1}"></div>`,
    actions: [{ label: "Cancel", cls: "btn-soft" }, { label: "Save", cls: "btn-primary", onClick: async () => {
      const q = document.getElementById("f-q").value.trim(), a = document.getElementById("f-a").value.trim(), order = +document.getElementById("f-o").value || 99;
      if (q.length < 3 || a.length < 3) { toast("Please fill in both the question and the answer.", "error"); return false; }
      try { isNew ? await addDoc(collection(db, "faqs"), { q, a, order }) : await updateDoc(doc(db, "faqs", f.id), { q, a, order }); toast("FAQ saved."); loadFaqs(); } catch (e) { toast("Could not save: " + (e.code || e.message), "error"); return false; } } }] });
}
$("f-add").onclick = () => editFaq(null);
$("f-seed").onclick = async () => { try { const b = writeBatch(db); DEFAULT_FAQS.forEach((f, i) => b.set(doc(collection(db, "faqs")), { ...f, order: i + 1 })); await b.commit(); toast("Default FAQs loaded. You can edit them now."); loadFaqs(); } catch (e) { toast("Could not load defaults: " + (e.code || e.message), "error"); } };

/* ---------- settings ---------- */
const SF = { announcement: "s-announce", currency: "s-cur", contactEmail: "s-email", contactPhone: "s-phone", whatsapp: "s-wa", contactNote: "s-note", instagram: "s-ig", facebook: "s-fb", tiktok: "s-tt", pinterest: "s-pin", youtube: "s-yt" };
async function loadSettings() {
  try { const s = await getDoc(doc(db, "settings", "site")); state.settings = s.exists() ? s.data() : {}; Object.entries(SF).forEach(([k, id]) => ($(id).value = state.settings[k] || "")); } catch (e) { fail("settings")(e); }
}
$("s-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = {}; Object.entries(SF).forEach(([k, id]) => (data[k] = $(id).value.trim()));
  for (const k of ["instagram", "facebook", "tiktok", "pinterest", "youtube"]) if (data[k] && !/^https:\/\//i.test(data[k])) return toast(`The ${k} link must start with https://`, "error");
  if (data.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.contactEmail)) return toast("That contact email doesn't look right.", "error");
  try { await setDoc(doc(db, "settings", "site"), data, { merge: true }); state.settings = { ...state.settings, ...data }; toast("Settings saved. The website updates on the next page load."); } catch (err) { toast("Could not save: " + (err.code || err.message), "error"); }
});