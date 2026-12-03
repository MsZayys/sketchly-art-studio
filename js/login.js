import { signIn, resetPassword, friendlyError, EMAIL_RE, authReady, safeNext, configured } from "./auth.js";
import { toast, modal } from "./ui.js";
import "./app.js";

const $ = (id) => document.getElementById(id);
if (!configured) $("config-warning").hidden = false;
authReady.then((u) => { if (u) location.replace(safeNext()); });
$("signup-link").href = "signup.html" + location.search;

const setErr = (id, msg) => { const f = $(id).closest(".field"); f.classList.toggle("invalid", !!msg); if (msg) f.querySelector(".err-msg").textContent = msg; return !msg; };
$("pw-toggle").onclick = () => { const i = $("password"); const show = i.type === "password"; i.type = show ? "text" : "password"; $("pw-toggle").textContent = show ? "Hide" : "Show"; $("pw-toggle").setAttribute("aria-pressed", show); };
["email", "password"].forEach((id) => $(id).addEventListener("input", () => { $(id).closest(".field").classList.remove("invalid"); $("form-err").hidden = true; }));

$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("email").value.trim(), pw = $("password").value;
  const ok = [setErr("email", !EMAIL_RE.test(email) ? "Please enter a valid email address." : ""), setErr("password", !pw ? "Please enter your password." : "")].every(Boolean);
  if (!ok) return;
  if (!configured) return toast("Accounts are not switched on yet.", "error");
  const b = $("login-btn"); b.disabled = true; b.textContent = "Logging in…";
  try {
    await signIn(email, pw);
    location.href = safeNext();
  } catch (err) {
    console.warn(err.code || err);
    $("form-err").textContent = friendlyError(err); $("form-err").hidden = false;
    b.disabled = false; b.textContent = "Log in";
  }
});

$("forgot").onclick = () => {
  modal({
    title: "Reset your password",
    html: `<p>Enter your account email and we'll send you a link to choose a new password.</p><div class="field" style="margin:0"><label for="rp-email">Email</label><input id="rp-email" type="email" autocomplete="email" value="${$("email").value.trim().replace(/"/g, "")}"><div class="err-msg">Please enter a valid email address.</div></div>`,
    actions: [
      { label: "Cancel", cls: "btn-soft" },
      { label: "Send reset link", cls: "btn-primary", onClick: async (close, btn) => {
        const inp = document.getElementById("rp-email"), email = inp.value.trim();
        const f = inp.closest(".field"); f.classList.toggle("invalid", !EMAIL_RE.test(email));
        if (!EMAIL_RE.test(email)) return false;
        if (!configured) { toast("Accounts are not switched on yet.", "error"); return false; }
        btn.disabled = true;
        try { await resetPassword(email); }
        catch (err) {
          // Do not reveal whether an account exists; only report real failures.
          if (err.code !== "auth/user-not-found") { toast(friendlyError(err), "error", 6000); btn.disabled = false; return false; }
        }
        toast("If an account exists for that email, a reset link is on its way. Check your inbox and spam folder.", "success", 8000);
      } }
    ]
  });
};
