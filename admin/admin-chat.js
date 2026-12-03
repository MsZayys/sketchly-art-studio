/* Admin side of the private chat. Sees every customer thread (rules: admin only). */
import { db } from "../firebase/firebase-init.js";
import { doc, collection, getDocs, writeBatch, updateDoc, deleteDoc, query, orderBy, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { esc, toast, fmtDate, confirmBox } from "../js/ui.js";

const $ = (id) => document.getElementById(id);
const secs = (t) => (t && t.seconds) || 0;
let chats = [], openId = null, offMsgs = null, started = false, sending = false, lastDocs = [];
const baseTitle = document.title;

export function startAdminChat() {
  if (started) return; started = true;
  onSnapshot(collection(db, "chats"), (snap) => {
    chats = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) })).sort((a, b) => secs(b.lastAt) - secs(a.lastAt));
    const n = chats.filter((c) => c.unreadAdmin).length;
    $("c-badge").hidden = !n; $("c-badge").textContent = n;
    document.title = n ? `(${n}) ${baseTitle}` : baseTitle;
    renderList();
    const cur = chats.find((c) => c.id === openId);
    if (cur && cur.unreadAdmin && panelOpen()) markRead();
  }, (e) => { console.error(e); $("c-list").innerHTML = `<div class="notice err">Could not load conversations (${esc(e.code || "error")}).</div>`; });

  $("c-back").onclick = () => { $("c-layout").classList.remove("has-thread"); };
  $("c-text").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("c-form").requestSubmit(); } });
  $("c-form").addEventListener("submit", send);
  $("c-del").onclick = removeThread;
  document.querySelectorAll(".a-tabs button").forEach((b) => b.addEventListener("click", () => { if (b.dataset.tab === "messages") setTimeout(markRead, 0); }));
}
const panelOpen = () => $("p-messages").classList.contains("active");

function renderList() {
  $("c-list").innerHTML = chats.length
    ? chats.map((c) => `<button type="button" class="c-item ${c.id === openId ? "sel" : ""} ${c.unreadAdmin ? "unread" : ""}" data-id="${esc(c.id)}"><span class="c-top"><b>${esc(c.customerName)}</b><span class="muted small">${fmtDate(c.lastAt)}</span></span><span class="c-prev">${c.lastFrom === "admin" ? "You: " : ""}${esc(c.lastText)}</span></button>`).join("")
    : `<div class="empty" style="padding:1.6rem 1rem"><div class="big">♡</div><p>No messages yet. When a customer writes to you, it appears here.</p></div>`;
  $("c-list").querySelectorAll(".c-item").forEach((b) => (b.onclick = () => openThread(b.dataset.id)));
}

function openThread(id) {
  openId = id; const c = chats.find((x) => x.id === id); if (!c) return;
  $("c-layout").classList.add("has-thread");
  $("c-empty").hidden = true; $("c-thread").hidden = false;
  $("c-name").textContent = c.customerName; $("c-email").textContent = c.customerEmail;
  renderList(); markRead();
  if (offMsgs) offMsgs();
  offMsgs = onSnapshot(query(collection(db, "chats", id, "messages"), orderBy("createdAt")), (snap) => {
    lastDocs = snap.docs;
    const box = $("c-msgs"), atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    box.innerHTML = snap.docs.map((d) => {
      const m = d.data({ serverTimestamps: "estimate" });
      return `<div class="msg ${m.from === "admin" ? "me" : "them"}" data-msg-id="${d.id}">
  <div class="bubble">
    ${m.orderRef ? `<span class="tag">Order ${esc(m.orderRef)}</span>` : ""}
    ${esc(m.text)}
  </div>
  <span class="time">${fmtDate(m.createdAt, true)}${m.editedAt ? " · Edited" : ""}</span>
  ${m.from === "admin" ? `
    <div class="msg-actions">
      <button type="button" class="btn btn-soft btn-sm" data-edit-msg="${d.id}">Edit</button>
      <button type="button" class="btn btn-danger btn-sm" data-delete-msg="${d.id}">Delete</button>
    </div>
  ` : ""}
</div>`;
    }).join("");
    box.querySelectorAll("[data-edit-msg]").forEach((btn) => {
  btn.onclick = async () => {
    const msgId = btn.dataset.editMsg;
    const message = snap.docs.find((d) => d.id === msgId);
    if (!message) return;

    const oldText = message.data().text;
    const newText = prompt("Edit your message:", oldText);

    if (newText === null) return;
    if (!newText.trim() || newText.trim().length > 2000) {
      return toast("Message must be between 1 and 2000 characters.", "error");
    }

    try {
      await updateDoc(doc(db, "chats", id, "messages", msgId), {
        text: newText.trim(),
        editedAt: serverTimestamp()
      });
      toast("Message updated.");
    } catch (e) {
      toast("Could not edit message: " + (e.code || e.message), "error");
    }
  };
});

box.querySelectorAll("[data-delete-msg]").forEach((btn) => {
  btn.onclick = async () => {
    const msgId = btn.dataset.deleteMsg;
    const docs = lastDocs, idx = docs.findIndex((d) => d.id === msgId);
    const target = docs[idx];
    // message-level Delete is only for the admin's OWN messages; customer messages are never deleted one by one
    if (!target || target.data().from !== "admin") return toast("You can only delete your own messages here.", "error");
    if (!(await confirmBox("Delete this message? This cannot be undone.", "Delete message", true))) return;
    btn.disabled = true;
    try {
      const b = writeBatch(db);
      b.delete(doc(db, "chats", id, "messages", msgId));                    // only this one message
      if (idx === docs.length - 1) {                                         // it was the latest: fix the chat preview
        const prev = docs[idx - 1] && docs[idx - 1].data({ serverTimestamps: "estimate" });
        b.update(doc(db, "chats", id), prev
          ? { lastText: String(prev.text).replace(/\s+/g, " ").slice(0, 120), lastFrom: prev.from, lastAt: prev.createdAt || serverTimestamp(), unreadCustomer: false }
          : { lastText: "Message deleted", lastFrom: "admin", lastAt: serverTimestamp(), unreadCustomer: false });
      }
      await b.commit();
      toast("Message deleted.", "info");
    } catch (e) {
      console.error(e); btn.disabled = false;
      toast(e.code === "permission-denied" ? "This message could not be deleted. Make sure the latest Firestore rules are published." : "Could not delete message: " + (e.code || e.message), "error");
    }
  };
});
    if (atBottom || snap.metadata.hasPendingWrites || box.dataset.id !== id) box.scrollTop = box.scrollHeight;
    box.dataset.id = id;
    const cur = chats.find((x) => x.id === id); if (cur && cur.unreadAdmin) markRead();
  }, (e) => { console.error(e); toast("Could not load this conversation: " + (e.code || e.message), "error"); });
}

async function markRead() {
  const c = chats.find((x) => x.id === openId);
  if (!c || !c.unreadAdmin || !panelOpen()) return;
  c.unreadAdmin = false;
  try { await updateDoc(doc(db, "chats", openId), { unreadAdmin: false }); } catch (e) { console.warn("markRead", e.code); }
}

async function send(e) {
  e.preventDefault();
  const text = $("c-text").value.trim();
  if (!openId) return;
  if (!text) return toast("Type a reply first.", "error");
  if (sending) return; sending = true; $("c-send").disabled = true;
  try {
    const b = writeBatch(db);
    b.set(doc(collection(db, "chats", openId, "messages")), { from: "admin", text, createdAt: serverTimestamp() });
    b.update(doc(db, "chats", openId), { lastText: text.replace(/\s+/g, " ").slice(0, 120), lastFrom: "admin", lastAt: serverTimestamp(), unreadCustomer: true, unreadAdmin: false });
    await b.commit(); $("c-text").value = "";
  } catch (err) { console.error(err); toast("Could not send: " + (err.code || err.message), "error", 7000); }
  finally { sending = false; $("c-send").disabled = false; $("c-text").focus(); }
}

async function removeThread() {
  const c = chats.find((x) => x.id === openId); if (!c) return;
  if (!(await confirmBox(`Delete the whole conversation with ${c.customerName}? This cannot be undone.`, "Delete conversation", true))) return;
  try {
    const msgs = await getDocs(collection(db, "chats", openId, "messages"));
    const b = writeBatch(db); msgs.docs.forEach((d) => b.delete(d.ref)); b.delete(doc(db, "chats", openId));
    await b.commit();
    if (offMsgs) { offMsgs(); offMsgs = null; }
    openId = null; $("c-thread").hidden = true; $("c-empty").hidden = false; $("c-layout").classList.remove("has-thread");
    toast("Conversation deleted.", "info");
  } catch (err) { console.error(err); toast("Could not delete: " + (err.code || err.message), "error"); }
}