import { db, configured } from "../firebase/firebase-init.js";
import { doc, setDoc, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { esc, toast, modal, compressImage, sha256 } from "./ui.js";
import { CATEGORIES, catById, SIZES, ART_TYPES, DELIVERY } from "./data.js";
import "./app.js";
import { authReady, currentUser } from "./auth.js";

const $ = (id) => document.getElementById(id);
const form = $("order-form");
const MAX_FILES = 5, MAX_MB = 8, OK_TYPES = ["image/jpeg", "image/png", "image/webp"];
let step = 1, images = [], submitting = false;

/* ---------- populate selects & prefill from URL ---------- */
$("category").innerHTML = `<option value="">Choose a category…</option>` + CATEGORIES.map((c) => `<option value="${c.id}">${c.name}</option>`).join("");
$("artType").innerHTML = `<option value="">Choose a type…</option>` + ART_TYPES.map((t) => `<option>${t}</option>`).join("");
$("size").innerHTML = `<option value="">Choose a size…</option>` + SIZES.map((t) => `<option>${t}</option>`).join("");
$("delivery-opts").innerHTML = DELIVERY.map((d, i) => `<label class="radio"><input type="radio" name="delivery" value="${d}" ${i === 2 ? "checked" : ""}><span>${d}</span></label>`).join("");
const qs = new URLSearchParams(location.search);
if (catById(qs.get("category"))) $("category").value = qs.get("category");
const inspired = (qs.get("inspired") || "").slice(0, 80);
if (inspired) { $("inspired-note").hidden = false; $("inspired-note").textContent = `You are ordering something similar to “${inspired}”. We'll mention it in your request.`; }

if (!configured) {
  $("config-warning").hidden = false;
}

/* ---------- optional customer account: guests can still order ---------- */
authReady.then(async (u) => {
  const n = $("acct-note"); if (!n) return;
  n.hidden = false;
  if (u) {
    n.innerHTML = `You're ordering as <strong>${esc(u.displayName || u.email)}</strong>. This order will be saved in <a href="account.html#orders">My Account</a>.`;
    if (!$("name").value && u.displayName) $("name").value = u.displayName;
    if (!$("email").value && u.email) $("email").value = u.email;
  } else {
    n.innerHTML = `Ordering as a guest is fine. <a href="login.html?next=order.html">Log in</a> or <a href="signup.html?next=order.html">create an account</a> to keep all your orders in one place.`;
  }
});

/* ---------- helpers ---------- */
const val = (id) => $(id).value.trim();
function setErr(id, bad, msg) {
  const f = $(id).closest(".field"); f.classList.toggle("invalid", bad);
  const m = f.querySelector(".err-msg"); if (m && msg) m.textContent = msg;
  return !bad;
}
const phoneOk = (v) => /^[+\d][\d\s\-().]{5,24}$/.test(v) && v.replace(/\D/g, "").length >= 7 && v.replace(/\D/g, "").length <= 15;
const emailOk = (v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

const validators = {
  1() {
    const a = setErr("name", val("name").length < 2, "Please enter your name (at least 2 letters).");
    const b = setErr("phone", !phoneOk(val("phone")), "Enter a valid contact number, e.g. 03xx xxxxxxx or +92 3xx xxxxxxx.");
    const c = setErr("email", !emailOk(val("email")), "That email address doesn't look right.");
    return a && b && c;
  },
  2() {
    const a = setErr("category", !$("category").value, "Please choose an art category.");
    const b = setErr("artType", !$("artType").value, "Please choose what the artwork is of.");
    const c = setErr("size", !$("size").value, "Please choose a size.");
    const d = setErr("sizeCustom", $("size").value === "Custom size" && val("sizeCustom").length < 2, "Tell us the custom size you have in mind.");
    const q = parseInt($("quantity").value, 10);
    const e = setErr("quantity", !(q >= 1 && q <= 20), "Quantity must be between 1 and 20.");
    const f = setErr("instructions", val("instructions").length < 10, "Please describe your idea in at least 10 characters so we can quote accurately.");
    return a && b && c && d && e && f;
  },
  3() {
    const f = $("files").closest(".field");
    const bad = images.length === 0;
    f.classList.toggle("invalid", bad);
    return !bad;
  },
  4() {
    const needArea = delivery() === DELIVERY[0];
    return setErr("area", needArea && val("area").length < 2, "Please enter your city or area.");
  },
  5() {
    const bad = !$("consent").checked;
    $("consent").closest(".field").classList.toggle("invalid", bad);
    return !bad;
  }
};
const delivery = () => form.querySelector("input[name=delivery]:checked").value;

/* ---------- stepper ---------- */
function go(n) {
  step = n;
  form.querySelectorAll(".step").forEach((s) => s.classList.toggle("active", +s.dataset.step === n));
  document.querySelectorAll("#stepper li").forEach((li, i) => { li.classList.toggle("active", i + 1 === n); li.classList.toggle("done", i + 1 < n); (i + 1 === n) ? li.setAttribute("aria-current", "step") : li.removeAttribute("aria-current"); });
  $("back").style.visibility = n === 1 ? "hidden" : "visible";
  $("next").hidden = n === 5; $("submit").hidden = n !== 5;
  if (n === 5) renderSummary();
  const top = $("order-top"); top.scrollIntoView({ behavior: "smooth", block: "start" });
  form.querySelector(".step.active").querySelector("input,select,textarea")?.focus({ preventScroll: true });
}
$("next").onclick = () => { if (validators[step]()) go(step + 1); else { toast("Please fix the highlighted fields.", "error"); form.querySelector(".invalid input,.invalid select,.invalid textarea,.invalid .drop input")?.focus(); } };
$("back").onclick = () => go(step - 1);
form.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.tagName !== "TEXTAREA" && e.target.tagName !== "BUTTON") { e.preventDefault(); if (step < 5) $("next").click(); } });
["name", "phone", "email", "category", "artType", "size", "sizeCustom", "quantity", "instructions", "area"].forEach((id) => $(id).addEventListener("input", () => $(id).closest(".field").classList.remove("invalid")));
$("size").onchange = () => { $("sizeCustom-wrap").hidden = $("size").value !== "Custom size"; };
$("instructions").addEventListener("input", () => ($("count").textContent = $("instructions").value.length));
form.querySelectorAll("input[name=delivery]").forEach((r) => (r.onchange = () => { $("area-wrap").hidden = delivery() !== DELIVERY[0]; }));
$("area-wrap").hidden = true; $("sizeCustom-wrap").hidden = true;
$("consent").addEventListener("change", () => $("consent").closest(".field").classList.remove("invalid"));

/* ---------- images ---------- */
function checkFile(f) {
  const ext = (f.name.split(".").pop() || "").toLowerCase();
  if (!OK_TYPES.includes(f.type) || !["jpg", "jpeg", "png", "webp"].includes(ext)) return `“${f.name}” is not a JPG, PNG or WebP image.`;
  if (f.size > MAX_MB * 1048576) return `“${f.name}” is larger than ${MAX_MB} MB. Please choose a smaller image.`;
  if (f.size < 1024) return `“${f.name}” looks empty or corrupted.`;
  return null;
}
function addFiles(list) {
  const errs = [];
  for (const f of list) {
    if (images.length >= MAX_FILES) { errs.push(`You can upload up to ${MAX_FILES} images. Remove one to add another.`); break; }
    const e = checkFile(f); if (e) { errs.push(e); continue; }
    images.push({ file: f, url: URL.createObjectURL(f) });
  }
  [...new Set(errs)].forEach((m) => toast(m, "error", 6500));
  $("files").closest(".field").classList.remove("invalid");
  renderThumbs();
}
function renderThumbs() {
  $("thumbs").innerHTML = images.map((im, i) => `<div class="thumb"><img src="${im.url}" alt="Reference image ${i + 1}"><div class="acts"><button type="button" data-replace="${i}">Replace</button><button type="button" data-remove="${i}" aria-label="Remove image ${i + 1}">Remove</button></div></div>`).join("");
  $("img-count").textContent = `${images.length} of ${MAX_FILES} images added`;
  $("thumbs").querySelectorAll("[data-remove]").forEach((b) => (b.onclick = () => { URL.revokeObjectURL(images[+b.dataset.remove].url); images.splice(+b.dataset.remove, 1); renderThumbs(); }));
  $("thumbs").querySelectorAll("[data-replace]").forEach((b) => (b.onclick = () => {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = OK_TYPES.join(",");
    inp.onchange = () => { const f = inp.files[0]; if (!f) return; const e = checkFile(f); if (e) return toast(e, "error", 6500); const i = +b.dataset.replace; URL.revokeObjectURL(images[i].url); images[i] = { file: f, url: URL.createObjectURL(f) }; renderThumbs(); };
    inp.click();
  }));
}
$("files").onchange = (e) => { addFiles([...e.target.files]); e.target.value = ""; };
const drop = $("drop");
["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", (e) => addFiles([...e.dataTransfer.files]));
renderThumbs();

/* ---------- summary ---------- */
function collect() {
  const c = catById($("category").value);
  const size = $("size").value === "Custom size" ? `Custom: ${val("sizeCustom")}` : $("size").value;
  let instr = val("instructions");
  if (inspired) instr = `[Inspired by gallery piece: ${inspired}] ${instr}`;
  return { name: val("name"), phone: val("phone"), email: val("email"), category: c.id, categoryName: c.name, artType: $("artType").value, size, colours: val("colours"), quantity: parseInt($("quantity").value, 10), instructions: instr.slice(0, 2000), delivery: delivery(), deliveryArea: delivery() === DELIVERY[0] ? val("area") : "" };
}
function renderSummary() {
  const d = collect();
  const blk = (t, n, rows) => `<div class="sum-block"><header><h3 style="margin:0;font-size:1.05rem">${t}</h3><button type="button" class="btn btn-soft btn-sm" data-edit="${n}">Edit</button></header><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v ? esc(v) : "<span class='muted'>-</span>"}</dd>`).join("")}</dl></div>`;
  $("summary").innerHTML =
    blk("Your details", 1, [["Name", d.name], ["Contact number", d.phone], ["Email", d.email]]) +
    blk("Artwork", 2, [["Category", d.categoryName], ["Type", d.artType], ["Size", d.size], ["Colours", d.colours], ["Quantity", String(d.quantity)], ["Instructions", d.instructions]]) +
    `<div class="sum-block"><header><h3 style="margin:0;font-size:1.05rem">Reference images</h3><button type="button" class="btn btn-soft btn-sm" data-edit="3">Edit</button></header><div class="thumbs" style="margin:0">${images.map((im, i) => `<div class="thumb"><img src="${im.url}" alt="Reference ${i + 1}"></div>`).join("")}</div></div>` +
    blk("Delivery", 4, [["Preference", d.delivery], ["Area", d.deliveryArea]]);
  $("summary").querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => go(+b.dataset.edit)));
}

/* ---------- submit ---------- */
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function makeRef() {
  const r = crypto.getRandomValues(new Uint8Array(10));
  const s = [...r].map((n) => ALPHA[n % ALPHA.length]).join("");
  return `SKT-${s.slice(0, 5)}-${s.slice(5)}`;
}
const setProg = (p, label) => { $("prog-bar").style.width = `${p}%`; $("prog-label").textContent = label; };

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (submitting) return;
  if (!configured) return toast("Ordering is not switched on yet. Please contact the studio directly.", "error", 7000);
  for (let s = 1; s <= 5; s++) if (!validators[s]()) { go(s); return toast("Please fix the highlighted fields.", "error"); }
  submitting = true; $("submit").disabled = true; $("back").disabled = true;
  $("prog-wrap").hidden = false; setProg(2, "Preparing your images…");
  try {
    const d = collect();
    const shrunk = [];
    for (let i = 0; i < images.length; i++) {
      shrunk.push({ name: images[i].file.name.slice(0, 120), data: await compressImage(images[i].file) });
      setProg(5 + ((i + 1) / images.length) * 35, `Preparing image ${i + 1} of ${images.length}…`);
    }
    const ref = makeRef();
    const last4 = d.phone.replace(/\D/g, "").slice(-4);
    const vh = await sha256(`${ref}|${last4}`);
    const at = new Date().toISOString();
    const entry = { status: "Request Received", note: "Your request was submitted.", at };
    setProg(45, "Sending your request…");
    await authReady;
    const user = currentUser();                       // null for guests
    const owner = user ? { uid: user.uid } : {};      // verified again by Firestore rules
    const batch = writeBatch(db);
    batch.set(doc(db, "orders", ref), { ref, ...d, ...owner, status: "Request Received", quote: null, imageCount: shrunk.length, createdAt: serverTimestamp(), history: [entry] });
    batch.set(doc(db, "tracking", ref), { ref, category: d.categoryName, artType: d.artType, ...owner, status: "Request Received", quote: null, currency: "", createdAt: serverTimestamp(), updates: [entry], vh });
    await batch.commit();
    const failed = [];
    for (let i = 0; i < shrunk.length; i++) {
      setProg(50 + (i / shrunk.length) * 48, `Uploading image ${i + 1} of ${shrunk.length}…`);
      let ok = false;
      for (let t = 0; t < 3 && !ok; t++) {
        try { await setDoc(doc(db, "orders", ref, "images", String(i)), { data: shrunk[i].data, name: shrunk[i].name, type: "image/jpeg", bytes: Math.round(shrunk[i].data.length * 0.75), createdAt: serverTimestamp() }); ok = true; }
        catch (err) { console.warn("image upload retry", err.code); await new Promise((r) => setTimeout(r, 600)); }
      }
      if (!ok) failed.push(i + 1);
    }
    setProg(100, "Done!");
    success(ref, failed);
    images.forEach((im) => URL.revokeObjectURL(im.url)); images = [];
    form.reset(); renderThumbs(); go(1);
  } catch (err) {
    console.error(err);
    const msg = err.code === "permission-denied" ? "The request was rejected by the server. Please check your details and try again." : err.code === "unavailable" ? "You seem to be offline. Please check your connection and try again." : err.message || "Something went wrong. Please try again.";
    toast(msg, "error", 8000);
  } finally {
    submitting = false; $("submit").disabled = false; $("back").disabled = false; $("prog-wrap").hidden = true; setProg(0, "");
  }
});

function success(ref, failed) {
  modal({
    title: "", html: `<div class="success"><svg class="tick" viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="38"/><path d="M26 43l11 11 21-23"/></svg>
    <h3>Your request is in!</h3><p>Thank you. Save your order reference:</p>
    <div class="refbox"><span id="ref-txt">${ref}</span><button class="btn btn-soft btn-sm" type="button" id="copy-ref">Copy</button></div>
    <p class="small">To track your order you will need this reference and the <strong>last 4 digits of the contact number</strong> you entered.</p>
    ${currentUser() ? '<p class="small">Find it any time in <a href="account.html#orders">My Account</a>.</p>' : ""}<p class="small">${esc("Every artwork is unique. We will review your request and confirm your custom price. Payment is cash on delivery only.")}</p>
    ${failed.length ? `<div class="notice err small">Image ${failed.join(", ")} could not be uploaded. Your order is saved. Please send those images to us and mention your reference.</div>` : ""}</div>`,
    actions: [{ label: "Track this order", cls: "btn-primary", onClick: () => { location.href = `track.html?ref=${ref}`; return false; } }, { label: "Back to home", cls: "btn-soft", onClick: () => { location.href = "index.html"; return false; } }],
    onOpen: (box) => { box.querySelector("#copy-ref").onclick = async () => { try { await navigator.clipboard.writeText(ref); toast("Reference copied."); } catch { toast("Select the reference and copy it manually.", "info"); } }; }
  });
}
go(1);
