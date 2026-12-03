# Admin account setup

Admin access needs **two** things, both created by you in the Firebase console. Nobody can grant themselves admin from the website.

1. **Create the login.** Firebase console → **Authentication → Users → Add user** → enter your email and a strong password (12+ characters, unique). Copy the **User UID** shown in the table.
2. **Authorise it.** **Firestore Database → Start collection** (first time) → Collection ID: `admins` → Document ID: **paste your User UID** → add one field (e.g. `role` : string : `owner`) → Save.
3. Open `/admin/` on your site, sign in. You should see the dashboard. A signed-in user without an `admins/<uid>` document is signed out immediately and the rules also block all their data access.

**More admins:** repeat steps 1–2 for each person.
**Remove an admin:** delete their `admins/<uid>` document (and the user, if you wish).
**Forgot password:** use the "Forgot password?" button on the admin login, or reset the user in the console.
**Never** put service-account keys or admin credentials in the website files. SKETCHLY needs none.
