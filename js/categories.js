import { CATEGORIES } from "./data.js";
import { observeReveals } from "./app.js";
const h = document.getElementById("cat-grid");
h.innerHTML = CATEGORIES.map((c) => `
  <article class="card cat-card reveal"><div class="cat-ico">${c.icon}</div><h2 style="font-size:1.3rem">${c.name}</h2><p>${c.desc}</p>
  <div class="row"><a class="btn btn-ghost btn-sm" href="gallery.html?cat=${c.id}">Explore</a><a class="btn btn-soft btn-sm" href="order.html?category=${c.id}">Order this</a></div></article>`).join("");
observeReveals(h);
