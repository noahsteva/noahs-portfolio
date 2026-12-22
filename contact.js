/* =========================================================
   Contact form. Messages go through Web3Forms to Noah's inbox
   with the subject "new folio message" (the access key is meant
   to be public: it can only send to the address it belongs to).
   ========================================================= */
(() => {
"use strict";

const ACCESS_KEY = "5f668000-3293-499f-8bfa-31f37f1e3aff";
const SUBJECT = "new folio message";
const LINKEDIN = "https://www.linkedin.com/in/noah-rubin-b21593227/";

const form = document.getElementById("contactForm");
const message = form.elements.message;
const email = form.elements.email;
const note = form.querySelector(".contact-note");
const send = form.querySelector(".contact-send");
const label = send.querySelector("span");

// At most two messages in 24 hours from one browser. This stops casual repeats; it can't stop
// someone who clears their browser or posts to the form service directly.
const LIMIT = 2, DAY = 24 * 60 * 60 * 1000, SENT = "folio-sent";
const sentToday = () => {
  try { return (JSON.parse(localStorage.getItem(SENT)) || []).filter(t => Date.now() - t < DAY); } catch { return []; }
};
const countSent = () => { try { localStorage.setItem(SENT, JSON.stringify([...sentToday(), Date.now()])); } catch {} };

const validEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
function say(text, ok) {
  note.classList.toggle("is-ok", !!ok);
  note.textContent = text;
}
function fail(text = "Something went wrong. Please try again, or message me on ") {
  note.classList.remove("is-ok");
  note.replaceChildren(text,
    Object.assign(document.createElement("a"), { href: LINKEDIN, target: "_blank", rel: "noopener", textContent: "LinkedIn" }), ".");
}

// typing in a box clears its outline; a sent form wakes up again
[message, email].forEach(f => f.addEventListener("input", () => {
  f.classList.remove("is-error"); f.removeAttribute("aria-invalid");
  if (!form.querySelector(".is-error")) say("");
  if (label.textContent === "Sent") label.textContent = "Submit";
}));

form.addEventListener("submit", async e => {
  e.preventDefault();
  const text = message.value.trim(), from = email.value.trim();
  const noText = !text, badEmail = !validEmail(from);
  message.classList.toggle("is-error", noText);
  email.classList.toggle("is-error", badEmail);
  message.setAttribute("aria-invalid", noText); email.setAttribute("aria-invalid", badEmail);
  if (noText || badEmail) {
    say(noText && badEmail ? "Please write a message and enter a valid email."
      : noText ? "Please write a message." : "Please enter a valid email.");
    (noText ? message : email).focus();
    return;
  }
  if (form.elements.botcheck.checked) return;            // a bot filled the hidden box
  if (sentToday().length >= LIMIT) { fail("You’ve sent two messages today. Please try again tomorrow, or message me on "); return; }
  send.disabled = true; label.textContent = "Sending"; say("");
  try {
    const res = await fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ access_key: ACCESS_KEY, subject: SUBJECT, from_name: "Folio", email: from, message: text, botcheck: false })
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.success) throw new Error(out.message || res.status);
    countSent();
    form.reset();
    label.textContent = "Sent";
    say("Thanks, I’ll be in touch soon.", true);
  } catch {
    label.textContent = "Submit";
    fail();
  } finally {
    send.disabled = false;
  }
});
})();
