import { randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import MailComposer from "nodemailer/lib/mail-composer";

/**
 * Outbound mail.
 *
 * Production uses the Gmail API with an OAuth2 refresh token, so no Google
 * app password is needed (app passwords are unavailable on many managed
 * accounts). A Gmail app password over SMTP remains supported as a fallback
 * for local development and existing installations.
 *
 * Configure Resend first when available, otherwise:
 *  - OAuth2: RAMSPORT_GMAIL_REFRESH_TOKEN plus RAMSPORT_GMAIL_CLIENT_ID /
 *    RAMSPORT_GMAIL_CLIENT_SECRET,
 *    with RAMSPORT_GMAIL_USER as the sending address.
 *  - SMTP:   RAMSPORT_GMAIL_APP_PASSWORD.
 */

const DEFAULT_SENDER = "rams.port905@gmail.com";
const INTERNAL_MAILBOX = "rams.port905@gmail.com";
const INTERNAL_ROLE_PATTERN = /^(admin|ceo|dev|support|finance|security)@ramsport\.com$/i;
const DEFAULT_RESEND_FROM = "RAMSport <onboarding@resend.dev>";

type ResendMail = { apiKey: string; from: string };

function resendMail(): ResendMail | null {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return null;
  return { apiKey, from: process.env.RESEND_FROM_EMAIL?.trim() || DEFAULT_RESEND_FROM };
}

export function senderAddress(): string {
  return process.env.RAMSPORT_GMAIL_USER?.trim() || DEFAULT_SENDER;
}

/** Where public contact-form enquiries are delivered. */
export function contactRecipient(): string {
  return process.env.RAMSPORT_CONTACT_EMAIL?.trim() || INTERNAL_MAILBOX;
}

/**
 * Internal role addresses are routing labels, not real mailboxes. They are
 * delivered to the main organisation mailbox with the role preserved in the
 * subject, so the organisation can sort and delegate work without owning the
 * ramsport.com domain.
 */
export function internalRecipient(role: "admin" | "contact" | "ceo" | "dev" | "support" | "finance" | "security"): string {
  return `${role}@ramsport.com`;
}

function routeInternalRecipient(to: string, subject: string): { to: string; subject: string } {
  if (!INTERNAL_ROLE_PATTERN.test(to.trim())) return { to, subject };
  return { to: INTERNAL_MAILBOX, subject: `[RAMSport/${to.split("@")[0].toUpperCase()}] ${subject}` };
}

type OAuthMail = { user: string; clientId: string; clientSecret: string; refreshToken: string };

function oauthMail(): OAuthMail | null {
  const refreshToken = process.env.RAMSPORT_GMAIL_REFRESH_TOKEN?.trim();
  if (!refreshToken) return null;
  // Keep Gmail sending credentials separate from Google sign-in credentials.
  const clientId = process.env.RAMSPORT_GMAIL_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.RAMSPORT_GMAIL_CLIENT_SECRET?.trim() || "";
  if (!clientId || !clientSecret) return null;
  return { user: senderAddress(), clientId, clientSecret, refreshToken };
}

function appPassword(): string | null {
  const password = process.env.RAMSPORT_GMAIL_APP_PASSWORD?.trim();
  return password || null;
}

export function mailConfigured(): boolean {
  return Boolean(oauthMail() || appPassword() || resendMail());
}

export type MailThreading = {
  /** RFC 5322 Message-ID for this message, including angle brackets. */
  messageId?: string;
  /** Message-ID of the message this one replies to, including angle brackets. */
  inReplyTo?: string;
  /** Ordered Message-ID chain of the conversation, including angle brackets. */
  references?: string[];
};

/** Builds a stable, RFC-shaped Message-ID using the configured sender domain. */
export function newMessageId(): string {
  const domain = (senderAddress().split("@")[1] ?? "ramsport.local").replace(/[^a-z0-9.-]/gi, "") || "ramsport.local";
  return `<${randomBytes(12).toString("hex")}.${Date.now().toString(36)}@${domain}>`;
}

async function sendViaResend(auth: ResendMail, to: string, subject: string, text: string, replyTo?: string, threading?: MailThreading): Promise<void> {
  const headers: Record<string, string> = {};
  if (threading?.messageId) headers["Message-ID"] = threading.messageId;
  if (threading?.inReplyTo) headers["In-Reply-To"] = threading.inReplyTo;
  if (threading?.references?.length) headers["References"] = threading.references.join(" ");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${auth.apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({ from: auth.from, to: [to], subject, text, ...(replyTo ? { reply_to: replyTo } : {}), ...(Object.keys(headers).length ? { headers } : {}) }),
    cache: "no-store",
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Resend email delivery failed (${response.status}). ${detail.slice(0, 300)}`);
  }
}

/* -------------------------------------------------------------------------- */
/* Gmail API (OAuth2)                                                          */
/* -------------------------------------------------------------------------- */

const tokenCache = new Map<string, { value: string; expiresAt: number }>();

async function accessToken(auth: OAuthMail): Promise<string> {
  const cacheKey = `${auth.clientId}\n${auth.refreshToken}`;
  const cached = tokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.value;

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: auth.clientId,
      client_secret: auth.clientSecret,
      refresh_token: auth.refreshToken,
      grant_type: "refresh_token",
    }).toString(),
    cache: "no-store",
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Gmail OAuth token refresh failed (${response.status}). ${detail.slice(0, 200)}`);
  }
  const data = await response.json() as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new Error("Gmail OAuth token refresh did not return an access token.");
  const ttl = Math.max(60, data.expires_in ?? 3_600);
  tokenCache.set(cacheKey, { value: data.access_token, expiresAt: Date.now() + ttl * 1_000 });
  return data.access_token;
}

async function sendViaGmailApi(auth: OAuthMail, to: string, subject: string, text: string, replyTo?: string, threading?: MailThreading): Promise<void> {
  const token = await accessToken(auth);
  const raw = await new MailComposer({
    from: auth.user,
    to,
    subject,
    text,
    ...(replyTo ? { replyTo } : {}),
    ...(threading?.messageId ? { messageId: threading.messageId } : {}),
    ...(threading?.inReplyTo ? { inReplyTo: threading.inReplyTo } : {}),
    ...(threading?.references?.length ? { references: threading.references.join(" ") } : {}),
  }).compile().build();

  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ raw: raw.toString("base64url") }),
    cache: "no-store",
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Gmail API send failed (${response.status}). ${detail.slice(0, 300)}`);
  }
}

/* -------------------------------------------------------------------------- */
/* SMTP (app password fallback)                                                */
/* -------------------------------------------------------------------------- */

async function sendViaSmtp(password: string, to: string, subject: string, text: string, replyTo?: string, threading?: MailThreading): Promise<void> {
  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: senderAddress(), pass: password },
  });
  await transport.sendMail({
    from: senderAddress(),
    to,
    subject,
    text,
    ...(replyTo ? { replyTo } : {}),
    ...(threading?.messageId ? { messageId: threading.messageId } : {}),
    ...(threading?.inReplyTo ? { inReplyTo: threading.inReplyTo } : {}),
    ...(threading?.references?.length ? { references: threading.references.join(" ") } : {}),
  });
}

/* -------------------------------------------------------------------------- */
/* Public API                                                                  */
/* -------------------------------------------------------------------------- */

export async function sendMail(to: string, subject: string, text: string, replyTo?: string, threading?: MailThreading): Promise<void> {
  const routed = routeInternalRecipient(to, subject);
  to = routed.to;
  subject = routed.subject;
  // Prefer the explicitly configured transactional provider. Gmail OAuth is
  // retained as the fallback so a stale Google refresh token cannot silently
  // block approval mail when Resend is configured.
  const resend = resendMail();
  if (resend) return sendViaResend(resend, to, subject, text, replyTo, threading);

  const auth = oauthMail();
  if (auth) return sendViaGmailApi(auth, to, subject, text, replyTo, threading);

  const password = appPassword();
  if (password) return sendViaSmtp(password, to, subject, text, replyTo, threading);

  throw new Error("Email delivery is not configured.");
}
