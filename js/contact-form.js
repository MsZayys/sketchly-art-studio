
import { db, configured } from "../firebase/firebase-init.js";
import {
  collection,
  addDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const form = document.getElementById("contact-form");
const statusBox = document.getElementById("contact-status");
const sendButton = document.getElementById("contact-send");

function showStatus(message, type) {
  statusBox.textContent = message;
  statusBox.className = `contact-status show ${type}`;
}

form?.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!configured) {
    showStatus("Message service is currently unavailable. Please try again later.", "error");
    return;
  }

  const name = document.getElementById("contact-name").value.trim();
  const email = document.getElementById("contact-email").value.trim().toLowerCase();
  const orderRef = document.getElementById("contact-ref").value.trim();
  const subject = document.getElementById("contact-subject").value.trim();
  const message = document.getElementById("contact-message").value.trim();

  if (name.length < 2 || name.length > 80 ||
      email.length < 5 || email.length > 120 ||
      subject.length < 2 || subject.length > 100 ||
      message.length < 10 || message.length > 2000 ||
      orderRef.length > 30) {
    showStatus("Please check your details and try again. Order reference must be 30 characters or less.", "error");
    return;
  }

  sendButton.disabled = true;
  sendButton.textContent = "Sending...";
  statusBox.className = "contact-status";

  try {
    const data = {
      name,
      email,
      subject,
      message,
      status: "new",
      createdAt: serverTimestamp()
    };

    if (orderRef) data.orderRef = orderRef;

    await addDoc(collection(db, "contactMessages"), data);

    form.reset();
    showStatus("Thank you! Your message has been sent successfully.", "success");
  } catch (error) {
    console.error("Contact form error:", error);
    showStatus("Sorry, your message could not be sent. Please try again.", "error");
  } finally {
    sendButton.disabled = false;
    sendButton.textContent = "Send Message";
  }
});
