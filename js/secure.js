/* SKETCHLY — private order access (shared by order.js and track.js).

   How customer access works (no Cloud Functions needed):
   1. Every new order gets a random private ACCESS KEY (125 bits). It is stored only in the admin-only
      order document, so the public can never read it.
   2. The customer's browser signs in anonymously (Firebase Auth) and writes a "member" document
      containing that key. Firestore Security Rules accept the write only if the key equals the key in
      the private order document. That membership is what unlocks messages and quotation decisions.
   3. Nothing in this file is a security boundary. The boundary is firestore.rules. */
import { customerServices } from "../firebase/firebase-init.js";
import { signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 symbols: no 0/1/I/O, so no modulo bias with bytes
export const KEY_RE = /^[A-HJ-NP-Z2-9]{5}(-[A-HJ-NP-Z2-9]{5}){4}$/;

export function genKey() {
  const r = crypto.getRandomValues(new Uint8Array(25));
  const s = [...r].map((n) => ALPHA[n % 32]).join("");
  return [0, 5, 10, 15, 20].map((i) => s.slice(i, i + 5)).join("-");
}
/* Accepts a key typed or pasted in any case, with or without dashes/spaces. Returns "" if invalid. */
export function normKey(v) {
  const s = String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (s.length !== 25) return "";
  const k = [0, 5, 10, 15, 20].map((i) => s.slice(i, i + 5)).join("-");
  return KEY_RE.test(k) ? k : "";
}
export function secureLink(ref, key, base) {
  const u = new URL("track.html", base || location.href);
  u.search = `?ref=${encodeURIComponent(ref)}`;
  u.hash = `k=${key}`;           // the fragment is never sent to any server or shown in referrers
  return u.toString();
}
export function readHashKey() {
  const m = /(?:^|[#&])k=([A-Za-z0-9-]+)/.exec(location.hash || "");
  return m ? normKey(m[1]) : "";
}

const LS = (ref) => `sk_key_${ref}`;
export function storeKey(ref, key) { try { localStorage.setItem(LS(ref), key); } catch { /* storage may be blocked */ } }
export function storedKey(ref) { try { return normKey(localStorage.getItem(LS(ref))); } catch { return ""; } }
export function forgetKey(ref) { try { localStorage.removeItem(LS(ref)); } catch { /* ignore */ } }

/* ---- customer session (separate Firebase app instance, anonymous sign-in) ---- */
function authReady(auth) {
  return new Promise((res) => { const un = onAuthStateChanged(auth, (u) => { un(); res(u); }); });
}
/* Existing session if any. Never creates one. */
export async function sessionUser() { return authReady(customerServices().auth); }
/* Existing session, or a fresh anonymous one. */
export async function ensureUser() {
  const { auth } = customerServices();
  let u = await authReady(auth);
  if (!u) u = (await signInAnonymously(auth)).user;
  return u;
}
export async function isMember(ref, user) {
  const { db } = customerServices();
  try { return (await getDoc(doc(db, "threads", ref, "members", user.uid))).exists(); }
  catch (e) { console.warn("membership check failed", e.code || e.message); return false; }
}
/* Prove knowledge of the key. Throws if the rules reject it (wrong key / order has no key / reset). */
export async function claim(ref, key) {
  const user = await ensureUser();
  if (await isMember(ref, user)) return user;
  const { db } = customerServices();
  await setDoc(doc(db, "threads", ref, "members", user.uid), { key, createdAt: serverTimestamp() });
  return user;
}
