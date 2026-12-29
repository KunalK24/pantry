import { getAuthenticatedUser } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { getProfile } from "@/services/profile-service";

export async function GET(request: Request) {
  try {
    const sessionUser = await getAuthenticatedUser(request);
    const user = sessionUser ? await getProfile(sessionUser.id) : null;

    if (!user) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    return Response.json({ user });
  } catch (error) {
    logger.error("request.failed", error, { method: "GET", route: "/api/auth/me" });
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
