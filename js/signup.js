import { signUp, friendlyError, passwordProblem, EMAIL_RE, authReady, safeNext, configured } from "./auth.js";
import { toast } from "./ui.js";
import "./app.js";

const $ = (id) => document.getElementById(id);
if (!configured) $("config-warning").hidden = false;
authReady.then((u) => { if (u) location.replace(safeNext()); });
$("login-link").href = "login.html" + location.search;

const setErr = (id, msg) => { const f = $(id).closest(".field"); f.classList.toggle("invalid", !!msg); if (msg) f.querySelector(".err-msg").textContent = msg; return !msg; };
document.querySelectorAll(".pw-toggle").forEach((b) => (b.onclick = () => {
  const i = $(b.dataset.for); const show = i.type === "password"; i.type = show ? "text" : "password";
  b.textContent = show ? "Hide" : "Show"; b.setAttribute("aria-pressed", show);
}));
$("password").addEventListener("input", () => {
  const p = $("password").value; let s = 0;
  if (p.length >= 8) s++; if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++; if (/\d/.test(p)) s++; if (/[^A-Za-z0-9]/.test(p) || p.length >= 12) s++;
  $("meter").style.width = `${s * 25}%`; $("meter-label").textContent = p ? ["Too short", "Weak", "Okay", "Good", "Strong"][s] : "";
});
["name", "email", "password", "confirm"].forEach((id) => $(id).addEventListener("input", () => $(id).closest(".field").classList.remove("invalid")));

$("signup-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("name").value.trim(), email = $("email").value.trim(), pw = $("password").value, c = $("confirm").value;
  const ok = [
    setErr("name", name.length < 2 ? "Please enter your full name." : ""),
    setErr("email", !EMAIL_RE.test(email) ? "Please enter a valid email address." : ""),
    setErr("password", passwordProblem(pw)),
    setErr("confirm", pw !== c ? "The passwords don't match." : "")
  ].every(Boolean);
  if (!ok) return toast("Please fix the highlighted fields.", "error");
  if (!configured) return toast("Accounts are not switched on yet.", "error");
  const b = $("signup-btn"); b.disabled = true; b.textContent = "Creating your account…";
  try {
    await signUp({ name, email, password: pw });
    toast("Welcome to SKETCHLY! Your account is ready.");
    setTimeout(() => (location.href = safeNext()), 700);
  } catch (err) {
    console.warn(err.code || err);
    if (err.code === "auth/email-already-in-use") setErr("email", friendlyError(err));
    toast(friendlyError(err), "error", 7000);
    b.disabled = false; b.textContent = "Create my account";
  }
});
