import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { firebaseConfig } from "./firebase-config.js";

export const configured = !/YOUR_/.test(`${firebaseConfig.apiKey}${firebaseConfig.projectId}${firebaseConfig.appId}`);
let db = null, auth = null;
if (configured) {
  const app = initializeApp(firebaseConfig);
  db = getFirestore(app);
  auth = getAuth(app);
}
export { db, auth };

/* Customer messaging uses a SECOND, separately named Firebase app instance.
   Firebase stores each app's sign-in session under its own name, so a customer's anonymous
   session can never replace (or be mistaken for) the admin's email/password session, even when
   both are used in the same browser. It is created lazily, only on pages that need it. */
let customer = null;
export function customerServices() {
  if (!configured) throw new Error("Firebase is not configured.");
  if (!customer) {
    const app = initializeApp(firebaseConfig, "customer");
    customer = { db: getFirestore(app), auth: getAuth(app) };
  }
  return customer;
}
