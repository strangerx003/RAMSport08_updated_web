import nodemailer from "nodemailer";

const sender = "rams.port905@gmail.com";

export function mailConfigured(): boolean {
  return Boolean(process.env.RAMSPORT_GMAIL_APP_PASSWORD?.trim());
}

export async function sendMail(to: string, subject: string, text: string, replyTo?: string): Promise<void> {
  const password = process.env.RAMSPORT_GMAIL_APP_PASSWORD?.trim();
  if (!password) throw new Error("Gmail mail delivery is not configured.");
  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: sender, pass: password },
  });
  await transport.sendMail({ from: sender, to, subject, text, ...(replyTo ? { replyTo } : {}) });
}
