import { logger } from "@/lib/logger";

export class EmailDeliveryError extends Error {
  constructor() {
    super("Email delivery unavailable");
    this.name = "EmailDeliveryError";
  }
}

export function isEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.ACCESS_REQUEST_FROM_EMAIL);
}

/** Sends a plain-text email. `label` names the message in server logs. */
export async function sendEmail({ to, subject, text, label }: {
  to: string;
  subject: string;
  text: string;
  label: string;
}) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.ACCESS_REQUEST_FROM_EMAIL;
  if (!apiKey || !from) {
    throw new EmailDeliveryError();
  }

  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: [to], subject, text }),
      signal: AbortSignal.timeout(10000),
    });
  } catch (error) {
    logger.error("email.send_failed", error, { label });
    throw new EmailDeliveryError();
  }

  if (!response.ok) {
    logger.warn("email.rejected", { label, status: response.status });
    await response.body?.cancel().catch(() => undefined);
    throw new EmailDeliveryError();
  }
  await response.body?.cancel().catch(() => undefined);
}
