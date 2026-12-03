export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function toast(msg, type = "success", ms = 4500) {
  let w = document.getElementById("toasts");
  if (!w) { w = document.createElement("div"); w.id = "toasts"; w.setAttribute("aria-live", "polite"); document.body.appendChild(w); }
  const t = document.createElement("div");
  t.className = `toast ${type}`;
  t.innerHTML = `<span class="ti">${type === "error" ? "!" : type === "info" ? "i" : "✓"}</span><span>${esc(msg)}</span>`;
  w.appendChild(t);
  requestAnimationFrame(() => t.classList.add("show"));
  setTimeout(() => { t.classList.remove("show"); setTimeout(() => t.remove(), 400); }, ms);
}

/* Accessible modal. actions: [{label, cls, onClick}] — onClick returning false keeps it open. */
export function modal({ title = "", html = "", actions = [], wide = false, onOpen } = {}) {
  const prev = document.activeElement;
  const ov = document.createElement("div");
  ov.className = "modal-ov";
  ov.innerHTML = `<div class="modal${wide ? " wide" : ""}" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1">
    <button class="modal-x" type="button" aria-label="Close">×</button>
    ${title ? `<h3 class="modal-title">${esc(title)}</h3>` : ""}
    <div class="modal-body">${html}</div>
    ${actions.length ? `<div class="modal-actions"></div>` : ""}</div>`;
  document.body.appendChild(ov);
  document.body.classList.add("no-scroll");
  const box = ov.querySelector(".modal");
  const close = () => {
    ov.classList.remove("show");
    document.body.classList.remove("no-scroll");
    document.removeEventListener("keydown", onKey);
    setTimeout(() => ov.remove(), 260);
    prev && prev.focus && prev.focus();
  };
  const onKey = (e) => {
    if (e.key === "Escape") close();
    if (e.key === "Tab") {
      const f = [...box.querySelectorAll("button, a[href], input, select, textarea")].filter((x) => !x.disabled && x.offsetParent !== null);
      if (!f.length) return;
      const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  };
  document.addEventListener("keydown", onKey);
  ov.addEventListener("mousedown", (e) => { if (e.target === ov) close(); });
  box.querySelector(".modal-x").onclick = close;
  const bar = ov.querySelector(".modal-actions");
  actions.forEach((a) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = `btn ${a.cls || "btn-soft"}`; b.textContent = a.label;
    b.onclick = async () => { if (a.onClick) { const r = await a.onClick(close, b); if (r === false) return; } close(); };
    bar.appendChild(b);
  });
  requestAnimationFrame(() => { ov.classList.add("show"); box.focus(); });
  onOpen && onOpen(box, close);
  return { close, el: box };
}

export function confirmBox(message, okLabel = "Yes, continue", danger = false) {
  return new Promise((res) => {
    let done = false;
    const m = modal({
      title: "Please confirm", html: `<p>${esc(message)}</p>`,
      actions: [
        { label: "Cancel", cls: "btn-soft", onClick: () => { done = true; res(false); } },
        { label: okLabel, cls: danger ? "btn-danger" : "btn-primary", onClick: () => { done = true; res(true); } }
      ]
    });
    const obs = new MutationObserver(() => { if (!document.body.contains(m.el) && !done) { done = true; res(false); obs.disconnect(); } });
    obs.observe(document.body, { childList: true });
  });
}

export const fmtDate = (v, withTime = false) => {
  if (!v) return "";
  const d = v.toDate ? v.toDate() : new Date(v);
  if (isNaN(d)) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}) });
};

/* Resize + re-encode any image to JPEG under maxChars (base64 length). Returns a data URL. */
export function compressImage(file, { maxDim = 1400, maxChars = 700000 } = {}) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("This file could not be read as an image.")); };
    img.onload = () => {
      URL.revokeObjectURL(url);
      let dim = maxDim;
      for (let round = 0; round < 6; round++) {
        const sc = Math.min(1, dim / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * sc)); c.height = Math.max(1, Math.round(img.height * sc));
        const x = c.getContext("2d");
        x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
        x.drawImage(img, 0, 0, c.width, c.height);
        for (const q of [0.86, 0.74, 0.62, 0.5]) {
          const out = c.toDataURL("image/jpeg", q);
          if (out.length <= maxChars) return resolve(out);
        }
        dim = Math.round(dim * 0.78);
      }
      reject(new Error("This image is too detailed to shrink. Please try a smaller one."));
    };
    img.src = url;
  });
}

export const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

export async function sha256(t) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
