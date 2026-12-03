/** Public contact validation and email delivery. No authenticated workspace access. */
import { randomBytes } from "node:crypto";
import { readRecord, writeRecord } from "./store";

export class ContactError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "ContactError";
  }
}

function contactBadRequest(message: string): never {
  throw new ContactError(400, message);
}

export type ContactEnquiry = { id: string; name: string; organisation: string; email: string; query: string; createdAt: string; status: "new" };
const contactAttempts = new Map<string, number>();
const disposableDomains = new Set(["mailinator.com", "guerrillamail.com", "10minutemail.com", "tempmail.com"]);

export async function submitContact(request: Request): Promise<Response> {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const lastAttempt = contactAttempts.get(forwarded) ?? 0;
  if (Date.now() - lastAttempt < 30_000) throw new ContactError(429, "Please wait before sending another enquiry.");
  const payload = await request.json().catch(() => null) as Record<string, unknown> | null;
  const name = String(payload?.name ?? "").trim().slice(0, 80);
  const organisation = String(payload?.organisation ?? "").trim().slice(0, 120);
  const email = String(payload?.email ?? "").trim().toLowerCase().slice(0, 254);
  const query = String(payload?.query ?? "").trim().slice(0, 3000);
  if (name.length < 2) throw contactBadRequest("Please enter your name.");
  if (query.length < 10) throw contactBadRequest("Please provide a little more detail about your enquiry.");
  const match = email.match(/^[^\s@]+@([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+)$/i);
  if (!match || disposableDomains.has(match[1])) throw contactBadRequest("Please use a valid business or personal email address.");
  try {
    const lookup = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(match[1])}&type=MX`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(4000) });
    const dns = await lookup.json() as { Status?: number; Answer?: unknown[] };
    if (!lookup.ok || dns.Status !== 0 || !dns.Answer?.length) throw new Error("no mail exchange");
  } catch {
    throw contactBadRequest("That email domain does not appear able to receive mail. Please check the address.");
  }
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const sender = process.env.RAMSPORT_CONTACT_SENDER?.trim();
  if (!apiKey || !sender) throw new ContactError(503, "Contact email is temporarily unavailable. Please try again later.");
  contactAttempts.set(forwarded, Date.now());
  const enquiry: ContactEnquiry = { id: randomBytes(12).toString("hex"), name, organisation, email, query, createdAt: new Date().toISOString(), status: "new" };
  const recipient = "rams.port905@gmail.com";
  const message = `Name: ${name}\nOrganisation: ${organisation || "Not provided"}\nEmail: ${email}\n\nEnquiry:\n${query}`;
  let delivery: Response;
  try {
    delivery = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json", "idempotency-key": `ramsport-contact-${enquiry.id}` },
      body: JSON.stringify([
        { from: sender, to: [recipient], reply_to: email, subject: `RAMSport enquiry from ${name}`, text: message },
        { from: sender, to: [email], reply_to: recipient, subject: "Your RAMSport enquiry", text: `Dear ${name},\n\nThank you for contacting RAMSport. We have received your enquiry and will respond to you by email.\n\nYour message:\n${query}\n\nKind regards,\nThe RAMSport team` },
      ]),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new ContactError(503, "We could not send your enquiry. Please try again later.");
  }
  const deliveryResult = await delivery.json().catch(() => null) as { data?: { id?: string }[] } | null;
  if (!delivery.ok || deliveryResult?.data?.length !== 2) throw new ContactError(503, "We could not send your enquiry. Please try again later.");
  const enquiries = await readRecord<ContactEnquiry[]>("contact-enquiries") ?? [];
  await writeRecord("contact-enquiries", [enquiry, ...enquiries].slice(0, 500));
  return new Response(JSON.stringify({ ok: true }), { status: 201, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}
