"use client";

import { useState } from "react";
import Icon from "./Icon";
import s from "./ai-front-desk.module.css";
import { CONTACT_EMAIL } from "./plans";

type Status = "idle" | "sending" | "done" | "error";

export default function DemoForm() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("sending");
    setError("");
    const f = new FormData(e.currentTarget);
    const payload = {
      name: f.get("name"),
      business: f.get("business"),
      phone: f.get("phone"),
      email: f.get("email"),
      businessType: f.get("businessType"),
      consent: f.get("consent") === "on",
      website: f.get("website")
    };
    try {
      const res = await fetch("/api/ai-front-desk-lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(typeof data.error === "string" ? data.error : `Something went wrong. Please email ${CONTACT_EMAIL}.`);
        setStatus("error");
        return;
      }
      setStatus("done");
    } catch {
      setError(`Network error. Please try again or email ${CONTACT_EMAIL}.`);
      setStatus("error");
    }
  }

  if (status === "done") {
    return (
      <div className={`${s.card} ${s.success}`} role="status">
        <span className={s.iconBox}><Icon name="check" size={26} /></span>
        <h3>Thanks, we got your request.</h3>
        <p>We’ll reach out to book your free demo. You’ll hear from a person at Marketech Digital, not a bot.</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className={`${s.card} ${s.form}`}>
      <div className={s.fields}>
        <label className={s.lbl}>Your name
          <input name="name" type="text" required autoComplete="name" maxLength={100} placeholder="Jane Smith" />
        </label>
        <label className={s.lbl}>Business name
          <input name="business" type="text" required autoComplete="organization" maxLength={150} placeholder="Smith Family Dental" />
        </label>
        <label className={s.lbl}>Phone
          <input name="phone" type="tel" required autoComplete="tel" inputMode="tel" maxLength={30} placeholder="(613) 555-0123" />
        </label>
        <label className={s.lbl}>Email
          <input name="email" type="email" required autoComplete="email" maxLength={150} placeholder="you@business.ca" />
        </label>
      </div>
      <label className={s.lbl}>Type of business (optional)
        <select name="businessType" defaultValue="">
          <option value="">Select one…</option>
          <option value="clinic">Clinic / health &amp; wellness</option>
          <option value="trades">Trades / home services</option>
          <option value="family-owned">Family-owned local business</option>
          <option value="other">Other local business</option>
        </select>
      </label>
      <div className={s.hp} aria-hidden="true">
        <label>Website<input name="website" type="text" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <label className={s.consent}>
        <input type="checkbox" name="consent" required />
        <span>I agree that Marketech Digital may contact me by phone, text or email about this demo request. I can withdraw consent any time by emailing {CONTACT_EMAIL}. We only use your details to arrange your demo and never sell them.</span>
      </label>
      {status === "error" && <p role="alert" className={s.err}>{error}</p>}
      <button type="submit" disabled={status === "sending"} className={`${s.btn} ${s.btnBlock}`}>
        {status === "sending" ? "Sending…" : "Book my free demo"}
      </button>
      <p className={s.microcopy}>Free, no obligation. No payment details needed. Prefer email? <a href={`mailto:${CONTACT_EMAIL}?subject=AI%20Front%20Desk%20demo`}>{CONTACT_EMAIL}</a></p>
    </form>
  );
}
