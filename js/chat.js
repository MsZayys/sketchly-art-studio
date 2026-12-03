/* Customer side of the private chat with the studio. One thread per customer: chats/{uid}. */
import { db } from "../firebase/firebase-init.js";
import { doc, collection, getDoc, updateDoc, deleteDoc, writeBatch, query, orderBy, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { esc, toast, fmtDate, confirmBox } from "./ui.js";

const $ = (id) => document.getElementById(id);
let user, profile, unread = false, lastSend = 0, started = false, lastDocs = [];

export function setChatOrders(orders) {
  const sel = $("chat-order"); if (!sel) return;
  sel.innerHTML = `<option value="">General question</option>` + orders.map((o) => `<option value="${esc(o.ref || o.id)}">${esc(o.ref || o.id)} · ${esc(o.category)}</option>`).join("");
}
const panelOpen = () => $("t-messages")?.classList.contains("active");
async function markRead() {
  if (!unread || !panelOpen()) return;
  unread = false;
  try { await updateDoc(doc(db, "chats", user.uid), { unreadCustomer: false }); } catch (e) { console.warn("markRead", e.code); }
}
export function onChatShown() { markRead(); const m = $("chat-msgs"); m.scrollTop = m.scrollHeight; }

export function startChat(u, p) {
  if (started) return; started = true; user = u; profile = p;
  const chatRef = doc(db, "chats", user.uid);
  onSnapshot(chatRef, (s) => {
    unread = !!(s.exists() && s.data().unreadCustomer);
    const b = $("msg-badge"); b.hidden = !unread; b.textContent = unread ? "New" : "";
    markRead();
  }, (e) => console.warn("chat meta", e.code));
  onSnapshot(query(collection(chatRef, "messages"), orderBy("createdAt")), (snap) => {
    lastDocs = snap.docs;
    const box = $("chat-msgs");
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    box.innerHTML = snap.empty
      ? `<div class="empty" style="margin:auto;border:0;background:none"><div class="big">♡</div><h3>Say hello!</h3><p>Ask about an order or an idea. Only you and the studio can see this conversation.</p></div>`
      : snap.docs.map((d) => {
          const m = d.data({ serverTimestamps: "estimate" });
          return `<div class="msg ${m.from === "customer" ? "me" : "them"}" data-msg-id="${d.id}">
  <div class="bubble">
    ${m.orderRef ? `<span class="tag">Order ${esc(m.orderRef)}</span>` : ""}
    ${esc(m.text)}
  </div>
  <span class="time">${m.from === "admin" ? "SKETCHLY Studio · " : ""}${fmtDate(m.createdAt, true)}${m.editedAt ? " · Edited" : ""}</span>
  ${m.from === "customer" ? `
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
    if (!newText.trim() || newText.trim().length > 1000) {
      return toast("Message must be between 1 and 1000 characters.", "error");
    }

    try {
      await updateDoc(doc(db, "chats", user.uid, "messages", msgId), {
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
    // customers can only ever delete their own messages (rules enforce this too)
    if (!target || target.data().from !== "customer") return toast("You can only delete your own messages.", "error");
    if (!(await confirmBox("Delete this message? This cannot be undone.", "Delete message", true))) return;
    btn.disabled = true;
    try {
      const b = writeBatch(db);
      b.delete(doc(db, "chats", user.uid, "messages", msgId));            // only this one message
      if (idx === docs.length - 1) {                                       // it was the latest: fix the chat preview
        const prev = docs[idx - 1] && docs[idx - 1].data();
        const keep = prev && prev.from === "customer";
        b.update(chatRef, { lastText: keep ? String(prev.text).replace(/\s+/g, " ").slice(0, 120) : "Message deleted", lastFrom: "customer", lastAt: serverTimestamp() });
      }
      await b.commit();
      toast("Message deleted.", "info");
    } catch (e) {
      console.error(e); btn.disabled = false;
      toast(e.code === "permission-denied" ? "This message could not be deleted. Please refresh and try again." : "Could not delete message: " + (e.code || e.message), "error");
    }
  };
});
    if (atBottom || snap.metadata.hasPendingWrites) box.scrollTop = box.scrollHeight;
  }, (e) => { console.error(e); $("chat-msgs").innerHTML = `<div class="notice err">We couldn't load your messages (${esc(e.code || "error")}).</div>`; });

  $("chat-text").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("chat-form").requestSubmit(); } });
  $("chat-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = $("chat-text").value.trim();
    if (!text) return toast("Please type a message first.", "error");
    if (Date.now() - lastSend < 1500) return toast("Please wait a moment before sending again.", "info");
    lastSend = Date.now();
    const btn = $("chat-send"); btn.disabled = true;
    try {
      const exists = (await getDoc(chatRef)).exists();
      const orderRef = $("chat-order").value;
      const b = writeBatch(db);
      b.set(doc(collection(chatRef, "messages")), { from: "customer", text, createdAt: serverTimestamp(), ...(orderRef ? { orderRef } : {}) });
      const preview = text.replace(/\s+/g, " ").slice(0, 120);
      if (exists) b.update(chatRef, { lastText: preview, lastFrom: "customer", lastAt: serverTimestamp(), unreadAdmin: true });
      else b.set(chatRef, { customerName: profile.name, customerEmail: (user.email || "").toLowerCase(), lastText: preview, lastFrom: "customer", lastAt: serverTimestamp(), unreadAdmin: true, unreadCustomer: false, createdAt: serverTimestamp() });
      await b.commit();
      $("chat-text").value = "";
    } catch (err) { console.error(err); toast(err.code === "permission-denied" ? "Your message could not be sent. Please log in again." : "Could not send your message. Check your connection.", "error"); }
    finally { btn.disabled = false; $("chat-text").focus(); }
  });
}