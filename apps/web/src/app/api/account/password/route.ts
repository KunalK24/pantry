import { getRequestSessionToken, requireAuth } from "@/lib/auth";
import { limitAuthRequest, noStore, readAuthRequest } from "@/lib/auth-request";
import { logger } from "@/lib/logger";
import { changePasswordSchema } from "@/schemas/auth";
import { changePassword } from "@/services/account-service";
import { InvalidCredentialsError } from "@/services/auth-service";

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    const sessionToken = getRequestSessionToken(request);
    if (auth.response || !sessionToken) {
      return auth.response ?? Response.json({ error: "Unauthorized" }, { status: 401, headers: noStore });
    }

    const { data, response } = await readAuthRequest(request, changePasswordSchema, "Use a new password of 8 to 200 characters.");
    if (response) {
      return response;
    }
    const limited = await limitAuthRequest("account-password", auth.user.id, request);
    if (limited) {
      return limited;
    }

    await changePassword(auth.user.id, sessionToken, data);
    return new Response(null, { status: 204, headers: noStore });
  } catch (error) {
    if (error instanceof InvalidCredentialsError) {
      // Not 401, which both clients treat as an ended session.
      return Response.json({ error: "Your current password is incorrect." }, { status: 403, headers: noStore });
    }
    logger.error("request.failed", error, { method: "POST", route: "/api/account/password" });
    return Response.json({ error: "Internal Server Error" }, { status: 500, headers: noStore });
  }
}
