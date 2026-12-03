# Deployment guide (Firebase Hosting, free Spark plan)

1. Install Node.js (LTS) then: `npm install -g firebase-tools` and `firebase login`.
2. In the project folder run `firebase init` → choose **Firestore** and **Hosting** (use existing project; keep `firestore.rules`; public directory `.`; single-page app: **No**; do not overwrite `index.html` or `404.html`). The included `firebase.json` already has the right settings, so you may skip `init` and just run `firebase use --add` to select your project.
3. Set your real URL in the SEO tags: `python3 tools/set-domain.py https://YOUR-PROJECT.web.app` (or your custom domain).
4. Deploy: `firebase deploy`.
5. Add your live domain to **Authentication → Settings → Authorised domains** if it is a custom domain.
6. (Optional) **Hosting → Add custom domain** and follow the DNS steps.
7. Submit `https://your-domain/sitemap.xml` to Google Search Console.

Other hosts (Netlify, Cloudflare Pages, GitHub Pages) also work: upload the folder as-is, no build step. Keep `404.html` at the root. Serve over HTTPS (needed for hashing in the tracking feature).
