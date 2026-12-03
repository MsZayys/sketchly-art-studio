# Setup guide (about 15 minutes)

## 1. Create the Firebase project
1. Go to https://console.firebase.google.com → **Add project** → name it (e.g. `sketchly`). Google Analytics is optional; you can turn it off.
2. **Build → Firestore Database → Create database**. Choose a region near your customers (e.g. `asia-south1` Mumbai) and **Production mode**.
3. **Build → Authentication → Get started → Sign-in method → Email/Password → Enable → Save.**
   Also open **Settings → User actions** and leave "email enumeration protection" on.

## 2. Add your configuration (the only code edit)
1. **Project settings (gear icon) → General → Your apps → `</>` Web** → register an app (hosting checkbox optional).
2. Copy the values from the `firebaseConfig` snippet into **`firebase/firebase-config.js`**:
   `apiKey`, `authDomain`, `projectId`, `messagingSenderId`, `appId`. Leave `storageBucket` empty.
   These are public web identifiers, not secrets; the rules protect your data.

## 3. Publish the security rules
1. **Firestore Database → Rules** tab.
2. Delete everything there, paste the whole contents of **`firestore.rules`**, press **Publish**.
   (Or with the CLI: `firebase deploy --only firestore:rules`.)

## 4. Authorised domains
**Authentication → Settings → Authorised domains**: `localhost` is there by default. After deployment, add your live domain (Firebase Hosting domains are added automatically).

## 5. Create your admin account → see `ADMIN-SETUP.md`

## 6. Run locally
VS Code → install **Live Server** → right-click `index.html` → **Open with Live Server**. (Opening files by double-click will not work: browsers block ES modules on `file://`.) Alternative: `python3 -m http.server 5500` in the project folder, then open http://localhost:5500.

## 7. First things to do in the admin
* **Site settings:** announcement text, currency label (e.g. `Rs.`), contact email/phone/WhatsApp, social links. The website footer and Contact page show only what you fill in.
* **Gallery:** upload your own artwork and publish it.
* **FAQ:** click "Load default FAQs to edit" if you want to customise the questions.
