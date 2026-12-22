import { clearSessionCookie, requireAuth } from "@/lib/auth";
import { limitAuthRequest, noStore, readAuthRequest } from "@/lib/auth-request";
import { logger } from "@/lib/logger";
import { deleteAccountSchema } from "@/schemas/auth";
import { deleteAccount } from "@/services/account-service";
import { InvalidCredentialsError } from "@/services/auth-service";

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (auth.response) {
      return auth.response;
    }

    const { data, response } = await readAuthRequest(request, deleteAccountSchema, "Enter your password.");
    if (response) {
      return response;
    }
    const limited = await limitAuthRequest("account-password", auth.user.id, request);
    if (limited) {
      return limited;
    }

    await deleteAccount(auth.user.id, data.password);
    return new Response(null, { status: 204, headers: { ...noStore, "Set-Cookie": clearSessionCookie() } });
  } catch (error) {
    if (error instanceof InvalidCredentialsError) {
      // Not 401, which both clients treat as an ended session.
      return Response.json({ error: "Your password is incorrect." }, { status: 403, headers: noStore });
    }
    logger.error("request.failed", error, { method: "POST", route: "/api/account/delete" });
    return Response.json({ error: "Internal Server Error" }, { status: 500, headers: noStore });
  }
}
