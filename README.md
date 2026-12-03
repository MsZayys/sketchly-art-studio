# SKETCHLY — Custom Art Studio

A complete custom-art commission website: gallery, 5-step order form with private reference images, secure order tracking, cash-on-delivery, and an admin dashboard. Plain HTML/CSS/JavaScript + Firebase Authentication + Cloud Firestore. No build step.

> **Status honesty:** this project was written and statically checked (syntax, file paths, links, element IDs). It was **not** run in a browser or against a live Firebase project in the environment that produced it, so please run through `docs/TESTING-CHECKLIST.md` once after setup.

## What you get
| Area | Files |
|---|---|
| Public pages | `index, categories, gallery, order, track, about, contact, faq, privacy, terms, 404 .html` |
| Admin | `admin/index.html`, `admin/admin.js` |
| Styles / scripts | `css/`, `js/` |
| Firebase | `firebase/firebase-config.js` (**your keys go here**), `firebase/firebase-init.js`, `firestore.rules` |
| Brand assets | `assets/images/` (your logo as WebP, favicon, social share image) |
| Guides | `docs/ACCOUNTS-SETUP.md`, `docs/MESSAGES-SETUP.md`, `docs/SETUP.md`, `docs/DEPLOYMENT.md`, `docs/ADMIN-SETUP.md`, `docs/TESTING-CHECKLIST.md` |

## Customer accounts (v2)
Sign up, login, forgot password, account dashboard (profile, My Orders, Order History, quoted prices), orders linked to the customer's Firebase UID, and Login/Sign Up/My Account/Logout in the navigation. Guest checkout and order tracking still work exactly as before. Setup: `docs/ACCOUNTS-SETUP.md`.

## Private messages (v3)
Logged-in customers can chat privately with the studio (My Account → Messages). The admin sees every conversation in the admin Messages tab, with unread badges and replies. Only the admin and the owning customer can read a thread. See `docs/MESSAGES-SETUP.md`.

## Quick start
1. Follow `docs/SETUP.md` (create a free Firebase project, paste its config, publish `firestore.rules`).
2. Follow `docs/ADMIN-SETUP.md` to create your admin login.
3. Run locally with VS Code **Live Server** (the site uses ES modules, so it must be served over `http://localhost`, not opened by double-clicking).
4. Deploy with `docs/DEPLOYMENT.md` (Firebase Hosting, free Spark plan).

## Key design decisions
* **Storage:** Firebase Storage now requires the paid Blaze plan for new projects, so SKETCHLY does **not** use it. Images are resized in the browser to JPEG (max ~700 KB each) and stored as private documents in Firestore (`orders/{ref}/images/*`). Only the admin can read them. Free tier is sufficient: Spark gives 1 GiB of Firestore storage, roughly 1,500+ images. If you outgrow it, you can switch to Cloudinary or the Blaze plan later.
* **Pricing:** all orders start with `quote = null`. Only the admin sets a price. No price is calculated by the site.
* **Payment:** cash on delivery only. There is no payment code and no order is ever marked paid.
* **Order privacy:** full orders (name, phone, notes, images) are admin-only. Customers get a separate public `tracking/{ref}` record with **no personal data**, readable only by its exact unguessable reference (never listable) and verified in the browser with the last 4 digits of their phone (stored only as a salted SHA-256 hash).
* **Admin:** Firebase email/password login. Rules treat you as admin only if the signed-in email is `mszayys@gmail.com` **and** a document exists at `admins/{your-uid}` (created only in the Firebase console). Customer sign-up can never grant admin.
* **Reviews:** customers can submit a review only when their tracked order is `Delivered` (enforced in the rules); it stays hidden until you publish it.
* **Gallery:** shows only artworks you upload and publish. There is no demo artwork. Until you upload, visitors see friendly empty states. Category icons are simple vector icons, not artwork.

## Services that need an account
* **Firebase** (Google account): Authentication + Firestore (+ Hosting if you use it). Free Spark plan is enough to start.
* **Google Fonts** (no account): loaded from fonts.googleapis.com.
* A domain name is optional.

## Known limits (read this)
* Anyone can submit an order request (no accounts), which is what makes spam possible. Rules cap field sizes and the image window, but for a public launch consider enabling **Firebase App Check** (reCAPTCHA) and watching your Firestore usage.
* The admin order list loads all orders in one query. That is fine for hundreds of orders; add paging if you reach thousands.
* Image uploads happen after the order record is created. If a customer's connection drops mid-upload, the order still exists with fewer images; the admin sees "images expected" and can ask the customer to resend.
* Privacy Policy and Terms are sensible starting text, not legal advice. Have them reviewed.
* Replace `https://YOUR-DOMAIN.example` in canonical/OG tags and `sitemap.xml` with your real URL: `python3 tools/set-domain.py https://your-site.web.app`.
