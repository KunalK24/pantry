import { getAuthenticatedUser } from "@/lib/auth";
import { logger } from "@/lib/logger";

export async function GET(request: Request) {
  try {
    const user = await getAuthenticatedUser(request);

    if (!user) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    return Response.json({ user });
  } catch (error) {
    logger.error("request.failed", error, { method: "GET", route: "/api/auth/me" });
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
