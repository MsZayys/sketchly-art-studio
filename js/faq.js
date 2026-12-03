import { fetchFaqs, faqHTML } from "./content.js";
import { observeReveals } from "./app.js";
fetchFaqs().then((l) => { const h = document.getElementById("faq-list"); h.innerHTML = faqHTML(l); observeReveals(h); });
