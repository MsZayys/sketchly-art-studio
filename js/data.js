const ic = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const CATEGORIES = [
  { id: "pencil-sketches", name: "Pencil Sketches", desc: "Soft, detailed graphite drawings with delicate shading.", icon: ic('<path d="M4 20l1-4L16 5l3 3L8 19l-4 1z"/><path d="M14 7l3 3"/>') },
  { id: "portrait-art", name: "Portrait Art", desc: "Lifelike portraits of people you love, drawn from your photos.", icon: ic('<circle cx="12" cy="9" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>') },
  { id: "watercolor-paintings", name: "Watercolor Paintings", desc: "Dreamy washes of colour, light and gentle blends.", icon: ic('<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/><path d="M9.5 15a2.5 2.5 0 0 0 2 2"/>') },
  { id: "acrylic-paintings", name: "Acrylic Paintings", desc: "Rich, bold colour and texture on paper or board.", icon: ic('<path d="M20 4l-9 9"/><path d="M9 13c-3 0-4 2-4 4 0 2-1 3-2 3 4 1 8 0 8-4 0-1-1-3-2-3z"/>') },
  { id: "canvas-art", name: "Canvas Art", desc: "Statement pieces painted on stretched canvas, ready to hang.", icon: ic('<rect x="4" y="3" width="16" height="12" rx="1.5"/><path d="M8 21l4-6 4 6M12 15v-2"/>') },
  { id: "digital-illustrations", name: "Digital Illustrations", desc: "Clean, colourful digital artwork delivered as print-ready files.", icon: ic('<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M10 18h4"/>') },
  { id: "character-art", name: "Character Art", desc: "Original characters, fan art and cute chibi-style drawings.", icon: ic('<circle cx="12" cy="12" r="8"/><path d="M9 10h.01M15 10h.01M8.5 14c1 2 6 2 7 0"/>') },
  { id: "calligraphy", name: "Calligraphy", desc: "Hand-lettered names, quotes and wedding or gift pieces.", icon: ic('<path d="M12 3l5 8-5 10-5-10 5-8z"/><path d="M12 11v4"/>') },
  { id: "handmade-art", name: "Handmade Art", desc: "Crafted keepsakes, cards and mixed-media gifts made by hand.", icon: ic('<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>') },
  { id: "other-custom-art", name: "Other Custom Art", desc: "Have something different in mind? Tell us and we will make it.", icon: ic('<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>') }
];
export const catById = (id) => CATEGORIES.find((c) => c.id === id);

export const STATUSES = ["Request Received", "Under Review", "Price Quoted", "Accepted", "In Progress", "Artwork Completed", "Ready for Delivery", "Delivered", "Cancelled"];

export const STATUS_HELP = {
  "Request Received": "We have your request and will look at it soon.",
  "Under Review": "We are reviewing your reference images and requirements.",
  "Price Quoted": "Your custom price is ready. Please review it and let us know your decision.",
  "Accepted": "Your order is confirmed and waiting for its turn on the easel.",
  "In Progress": "Your artwork is being created.",
  "Artwork Completed": "Your artwork is finished.",
  "Ready for Delivery": "Your artwork is packed and ready for delivery or hand-over.",
  "Delivered": "Your artwork has been delivered. Thank you!",
  "Cancelled": "This order has been cancelled."
};

export const DEFAULT_FAQS = [
  { q: "How do I order a custom artwork?", a: "Open the Order page, choose a category, describe what you would like and upload reference images. We review your request and reply with a custom price. You never need an account." },
  { q: "How much does an artwork cost?", a: "Every artwork is unique, so every order gets a custom price. After we see your references and requirements, we quote a price. You decide whether to accept it." },
  { q: "How do I pay?", a: "Cash on delivery only. You pay when the artwork is delivered or handed over to you. There is no online payment and nothing is charged when you submit a request." },
  { q: "How long will my artwork take?", a: "It depends on the size, medium and detail. We share an estimate with your quotation." },
  { q: "Can I track my order?", a: "Yes. Use the Track Order page with your order reference and the last 4 digits of the contact number you ordered with." },
  { q: "What images should I upload?", a: "Clear, well-lit photos work best. You can upload up to 5 JPG, PNG or WebP images, each up to 8 MB." },
  { q: "Can I cancel or change my order?", a: "Contact us as soon as possible with your order reference. Changes are easiest before work begins." }
];

export const SIZES = ["A5 (small)", "A4 (standard)", "A3 (large)", "A2 (extra large)", "Custom size", "Not sure - suggest one for me"];
export const ART_TYPES = ["Portrait of a person", "Couple or duo", "Family or group", "Pet", "Character or original character", "Landscape or scenery", "Name, quote or lettering", "Gift piece", "Something else"];
export const DELIVERY = ["Home delivery", "Collection or hand-over arranged with the studio", "Decide after I receive my quotation"];
