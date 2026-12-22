import { checkNativeRequestOrigin, clearSessionCookie } from "@/lib/auth";
import { clearSignInLimit } from "@/lib/auth-rate-limit";
import { limitAuthRequest, noStore, readAuthRequest } from "@/lib/auth-request";
import { logger } from "@/lib/logger";
import { passwordResetSchema } from "@/schemas/auth";
import { InvalidPasswordResetError, resetPassword } from "@/services/account-service";

export async function POST(request: Request) {
  const originResponse = checkNativeRequestOrigin(request);
  if (originResponse) {
    return originResponse;
  }

  const { data, response } = await readAuthRequest(request, passwordResetSchema, "Invalid password reset");
  if (response) {
    return response;
  }
  const limited = await limitAuthRequest("password-reset-confirm", data.token, request);
  if (limited) {
    return limited;
  }

  try {
    const { email } = await resetPassword(data);
    await clearSignInLimit(email);
    return new Response(null, { status: 204, headers: { ...noStore, "Set-Cookie": clearSessionCookie() } });
  } catch (error) {
    if (error instanceof InvalidPasswordResetError) {
      return Response.json({ error: "This reset link is invalid or has expired." }, { status: 400, headers: noStore });
    }
    logger.error("request.failed", error, { method: "POST", route: "/api/auth/password-reset/confirm" });
    return Response.json({ error: "Internal Server Error" }, { status: 500, headers: noStore });
  }
}
