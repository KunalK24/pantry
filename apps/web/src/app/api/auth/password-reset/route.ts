import { after } from "next/server";

import { checkNativeRequestOrigin } from "@/lib/auth";
import { limitAuthRequest, noStore, readAuthRequest } from "@/lib/auth-request";
import { logger } from "@/lib/logger";
import { passwordResetRequestSchema } from "@/schemas/auth";
import { canSendPasswordReset, sendPasswordReset } from "@/services/account-service";

export async function POST(request: Request) {
  const originResponse = checkNativeRequestOrigin(request);
  if (originResponse) {
    return originResponse;
  }

  const { data, response } = await readAuthRequest(request, passwordResetRequestSchema, "Enter a valid email address.");
  if (response) {
    return response;
  }
  if (!canSendPasswordReset()) {
    return Response.json({ error: "Password reset is temporarily unavailable." }, { status: 503, headers: noStore });
  }
  const limited = await limitAuthRequest("password-reset", data.email, request);
  if (limited) {
    return limited;
  }

  // Sending after the response keeps its content and timing the same whether or
  // not the account exists.
  after(() => sendPasswordReset(data.email).catch((error: unknown) => {
    logger.error("password_reset.send_failed", error);
  }));
  return Response.json({ message: "Request received" }, { status: 202, headers: noStore });
}
