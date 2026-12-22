import {
  checkRequestOrigin,
  clearSessionCookie,
  getSessionToken,
} from "@/lib/auth";
import { logger } from "@/lib/logger";
import { signOut } from "@/services/auth-service";

export async function POST(request: Request) {
  const originResponse = checkRequestOrigin(request);
  if (originResponse) {
    return originResponse;
  }

  try {
    const token = getSessionToken(request);

    if (token) {
      await signOut(token);
    }

    return new Response(null, {
      status: 204,
      headers: {
        "Set-Cookie": clearSessionCookie(),
      },
    });
  } catch (error) {
    logger.error("request.failed", error, { method: "POST", route: "/api/auth/sign-out" });
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
