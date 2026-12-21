/** Public contact validation and email delivery. No authenticated workspace access. */
import { randomBytes } from "node:crypto";
import { readRecord, writeRecord } from "./store";
import { contactRecipient, mailConfigured, newMessageId, sendMail } from "./mail";
import { createSupabaseAccessRequest } from "./supabase";

export class ContactError extends Error {
  constructor(public status: number, message: string, public headers?: Record<string, string>) {
    super(message);
    this.name = "ContactError";
  }
}

function contactBadRequest(message: string): never {
  throw new ContactError(400, message);
}

export type ContactEnquiry = {
  id: string;
  name: string;
  organisation: string;
  email: string;
  query: string;
  createdAt: string;
  status: "new" | "approved" | "rejected";
  approvedEmails?: string[];
  approvedAt?: string;
  approvedBy?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  /** Message-ID of the acknowledgement sent to the enquirer; used to thread replies. */
  confirmationMessageId?: string;
  replies?: ContactEnquiryReply[];
};

export type ContactEnquiryReply = {
  id: string;
  body: string;
  subject: string;
  messageId: string;
  sentAt: string;
  sentBy: string;
};
const contactAttempts = new Map<string, number>();
const disposableDomains = new Set(["mailinator.com", "guerrillamail.com", "10minutemail.com", "tempmail.com"]);

function rememberContactAttempt(key: string, at: number) {
  contactAttempts.set(key, at);
  if (contactAttempts.size <= 10_000) return;
  for (const [candidate, stamp] of contactAttempts) {
    if (at - stamp > 30_000) contactAttempts.delete(candidate);
  }
  // Hard bound for pathological floods of distinct keys.
  if (contactAttempts.size > 20_000) contactAttempts.clear();
}

export async function submitContact(request: Request): Promise<Response> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > 65_536) throw new ContactError(413, "Request body is too large.");
  const chain = (request.headers.get("x-forwarded-for") ?? "").split(",").map(value => value.trim()).filter(Boolean);
  // The right-most hop is appended by our own proxy; the left-most is supplied
  // by the client and trivially spoofed, so it must not be the only key.
  const forwarded = chain.at(-1) ?? request.headers.get("x-real-ip")?.trim() ?? "";
  const payload = await request.json().catch(() => null) as Record<string, unknown> | null;
  const name = String(payload?.name ?? "").trim().slice(0, 80);
  const organisation = String(payload?.organisation ?? "").trim().slice(0, 120);
  const email = String(payload?.email ?? "").trim().toLowerCase().slice(0, 254);
  const query = String(payload?.query ?? "").trim().slice(0, 3000);
  const consent = payload?.consent === true || payload?.consent === "yes" || payload?.consent === "on";
  if (name.length < 2) throw contactBadRequest("Please enter your name.");
  if (query.length < 10) throw contactBadRequest("Please provide a little more detail about your enquiry.");
  if (!consent) throw contactBadRequest("Please confirm that RAMSport may use your details to respond.");
  const match = email.match(/^[^\s@]+@([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+)$/i);
  if (!match || disposableDomains.has(match[1])) throw contactBadRequest("Please use a valid business or personal email address.");
  const now = Date.now();
  const ipKey = forwarded ? `ip:${forwarded}` : null;
  const emailKey = `email:${email}`;
  if ((ipKey && now - (contactAttempts.get(ipKey) ?? 0) < 30_000) || now - (contactAttempts.get(emailKey) ?? 0) < 30_000) {
    const retryAt = Math.max(
      ipKey ? (contactAttempts.get(ipKey) ?? 0) + 30_000 : 0,
      (contactAttempts.get(emailKey) ?? 0) + 30_000,
    );
    throw new ContactError(429, "Please wait before sending another enquiry.", {
      "retry-after": String(Math.max(1, Math.ceil((retryAt - now) / 1000))),
    });
  }
  // Record the attempt before the DNS lookup and mail send so repeated requests
  // cannot use the endpoint as a free DNS resolver or exhaust the mail quota,
  // even while mail delivery is unavailable.
  if (ipKey) rememberContactAttempt(ipKey, now);
  rememberContactAttempt(emailKey, now);
  try {
    const lookup = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(match[1])}&type=MX`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(4000) });
    const dns = await lookup.json() as { Status?: number; Answer?: unknown[] };
    if (!lookup.ok || dns.Status !== 0 || !dns.Answer?.length) throw new Error("no mail exchange");
  } catch {
    throw contactBadRequest("That email domain does not appear able to receive mail. Please check the address.");
  }
  if (!mailConfigured()) throw new ContactError(503, "Contact email is temporarily unavailable. Please try again later.");
  const confirmationMessageId = newMessageId();
  const enquiry: ContactEnquiry = { id: randomBytes(12).toString("hex"), name, organisation, email, query, createdAt: new Date().toISOString(), status: "new", confirmationMessageId };
  await createSupabaseAccessRequest({ name, organisation, email, reason: query });
  const recipient = contactRecipient();
  const message = `Name: ${name}\nOrganisation: ${organisation || "Not provided"}\nEmail: ${email}\n\nEnquiry:\n${query}`;
  try {
    await sendMail(recipient, `RAMSport enquiry from ${name}`, message, email);
    await sendMail(email, "Your RAMSport enquiry", `Dear ${name},\n\nThank you for contacting RAMSport. We have received your enquiry and will respond to you by email.\n\nYour message:\n${query}\n\nKind regards,\nThe RAMSport team`, recipient, { messageId: confirmationMessageId });
  } catch {
    throw new ContactError(503, "We could not send your enquiry. Please try again later.");
  }
  const enquiries = await readRecord<ContactEnquiry[]>("contact-enquiries") ?? [];
  await writeRecord("contact-enquiries", [enquiry, ...enquiries].slice(0, 500));
  return new Response(JSON.stringify({ ok: true }), { status: 201, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}
