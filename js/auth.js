import { auth, db, configured } from "../firebase/firebase-init.js";
import { ADMIN_EMAIL } from "../firebase/firebase-config.js";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, onAuthStateChanged, updateProfile } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export { configured };
/* Resolves once with the current user (or null) as soon as Firebase has restored the session. */
export const authReady = configured
  ? new Promise((res) => { const off = onAuthStateChanged(auth, (u) => { off(); res(u); }); })
  : Promise.resolve(null);
export const onUser = (cb) => (configured ? onAuthStateChanged(auth, cb) : cb(null));
export const currentUser = () => (configured ? auth.currentUser : null);

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const passwordProblem = (p) =>
  p.length < 8 ? "Use at least 8 characters." : !/[A-Za-z]/.test(p) || !/\d/.test(p) ? "Include at least one letter and one number." : "";

const MSG = {
  "auth/email-already-in-use": "An account with this email already exists. Try logging in instead.",
  "auth/invalid-email": "That email address doesn't look right.",
  "auth/weak-password": "That password is too weak. Use at least 8 characters with letters and numbers.",
  "auth/invalid-credential": "That email or password is not correct.",
  "auth/wrong-password": "That email or password is not correct.",
  "auth/user-not-found": "That email or password is not correct.",
  "auth/user-disabled": "This account has been disabled. Please contact the studio.",
  "auth/too-many-requests": "Too many attempts. Please wait a few minutes and try again.",
  "auth/network-request-failed": "Network problem. Please check your connection and try again.",
  "auth/requires-recent-login": "For your security, please log in again and retry.",
  "app/reserved-email": "This email address is reserved. Please use a different email.",
  "permission-denied": "Your account was created but the profile could not be saved. Please log in again."
};
export const friendlyError = (e) => MSG[e && e.code] || "Something went wrong. Please try again.";

/* Creates /customers/{uid} if it does not exist yet (also heals accounts whose profile write failed). */
export async function ensureProfile(user, name) {
  const ref = doc(db, "customers", user.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) return snap.data();
  const data = { name: (name || user.displayName || "Customer").trim().slice(0, 80), email: (user.email || "").toLowerCase(), createdAt: serverTimestamp() };
  if (data.name.length < 2) data.name = "Customer";
  await setDoc(ref, data);
  return { ...data, createdAt: new Date() };
}

export async function signUp({ name, email, password }) {
  if (email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase()) throw { code: "app/reserved-email" };
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  try { await updateProfile(cred.user, { displayName: name }); } catch (e) { console.warn(e); }
  await ensureProfile(cred.user, name);
  return cred.user;
}
export const signIn = (email, password) => signInWithEmailAndPassword(auth, email.trim(), password);
export const logout = () => signOut(auth);
export const resetPassword = (email) => sendPasswordResetEmail(auth, email.trim());

/* Only same-site pages from this list are allowed as a post-login destination. */
export function safeNext() {
  const n = new URLSearchParams(location.search).get("next");
  return ["order.html", "account.html"].includes(n) ? n : "account.html";
}
export const updateName = (user, name) => updateProfile(user, { displayName: name });
