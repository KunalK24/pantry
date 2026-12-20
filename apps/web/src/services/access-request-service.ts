import { type AccessRequestInput } from "@/schemas/access-request";
import { sendEmail } from "@/services/email-service";

export class AccessRequestDeliveryError extends Error {
  constructor() {
    super("Access request notification unavailable");
    this.name = "AccessRequestDeliveryError";
  }
}

export async function sendAccessRequest(input: AccessRequestInput) {
  const to = process.env.ACCESS_REQUEST_TO_EMAIL;
  if (!to) {
    throw new AccessRequestDeliveryError();
  }

  try {
    await sendEmail({
      to,
      subject: "Pantry access request",
      text: `Name: ${input.name}\nEmail: ${input.email}\n\nWhy they want to test Pantry:\n${input.reason}`,
      label: "Access request notification",
    });
  } catch {
    throw new AccessRequestDeliveryError();
  }
}
