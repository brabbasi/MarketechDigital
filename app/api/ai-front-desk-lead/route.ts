import { NextResponse } from "next/server";

export const runtime = "nodejs";

/**
 * Demo-request endpoint for /ai-front-desk.
 * Emails each lead to AI_FRONT_DESK_LEAD_TO (default hello@getmarketechdigital.com) using the same
 * Resend setup as /api/lead (RESEND_API_KEY, optional LEAD_FROM_EMAIL). If RESEND_API_KEY is not set,
 * the lead is logged and the visitor is told to email hello@ directly.
 */

type Payload = {
  name?: string;
  business?: string;
  phone?: string;
  email?: string;
  businessType?: string;
  consent?: boolean;
  website?: string; // honeypot
};

const DEFAULT_TO = "hello@getmarketechdigital.com";

const clean = (v: unknown, max = 200) =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "";

const esc = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Payload | null;
  if (!body) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });

  // Honeypot: bots fill the hidden field. Pretend success, send nothing.
  if (clean(body.website)) return NextResponse.json({ ok: true });

  const lead = {
    name: clean(body.name, 100),
    business: clean(body.business, 150),
    phone: clean(body.phone, 30),
    email: clean(body.email, 150),
    businessType: clean(body.businessType, 50)
  };
  const digits = lead.phone.replace(/\D/g, "");
  if (
    !lead.name ||
    !lead.business ||
    digits.length < 10 ||
    digits.length > 15 ||
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(lead.email) ||
    body.consent !== true
  ) {
    return NextResponse.json({ ok: false, error: "Please complete all fields with a valid phone and email." }, { status: 422 });
  }

  const to = process.env.AI_FRONT_DESK_LEAD_TO || DEFAULT_TO;
  const subject = `AI Front Desk demo request: ${lead.business} (${lead.name})`;
  const text = [
    "New AI Front Desk demo request",
    `Name: ${lead.name}`,
    `Business: ${lead.business}`,
    `Phone: ${lead.phone}`,
    `Email: ${lead.email}`,
    `Business type: ${lead.businessType || "Not provided"}`,
    "Consent to be contacted: yes",
    `Received: ${new Date().toISOString()}`
  ].join("\n");
  const html = `<div style="font-family:Arial,sans-serif;line-height:1.6"><h2>New AI Front Desk demo request</h2>${[
    ["Name", lead.name],
    ["Business", lead.business],
    ["Phone", lead.phone],
    ["Email", lead.email],
    ["Business type", lead.businessType || "Not provided"]
  ]
    .map(([k, v]) => `<p><strong>${k}:</strong> ${esc(v)}</p>`)
    .join("")}<p>Consent to be contacted: yes</p></div>`;

  if (!process.env.RESEND_API_KEY) {
    console.error("AI_FRONT_DESK_LEAD_EMAIL_NOT_CONFIGURED", text);
    return NextResponse.json(
      { ok: false, error: `Online booking is temporarily unavailable. Please email ${DEFAULT_TO} and we’ll set up your demo.` },
      { status: 503 }
    );
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.LEAD_FROM_EMAIL || `Marketech Digital <contact@getmarketechdigital.com>`,
        to: [to],
        reply_to: lead.email,
        subject,
        text,
        html
      })
    });
    if (!res.ok) {
      console.error("AI Front Desk lead email failed", await res.text(), text);
      return NextResponse.json(
        { ok: false, error: `We couldn’t send your request. Please email ${DEFAULT_TO} directly.` },
        { status: 502 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("AI Front Desk lead error", err, text);
    return NextResponse.json({ ok: false, error: `We couldn’t send your request. Please email ${DEFAULT_TO} directly.` }, { status: 500 });
  }
}
