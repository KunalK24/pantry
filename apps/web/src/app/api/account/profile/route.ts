import { requireAuth } from "@/lib/auth";
import { noStore, readAuthRequest } from "@/lib/auth-request";
import { ContentBlockedError, contentBlockedResponse } from "@/lib/content-filter";
import { logger } from "@/lib/logger";
import { updateProfileSchema } from "@/schemas/auth";
import { updateProfileName } from "@/services/profile-service";

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (auth.response) {
      return auth.response;
    }
    const { data, response } = await readAuthRequest(request, updateProfileSchema, "Enter a name of up to 60 characters.");
    if (response) {
      return response;
    }
    return Response.json({ user: await updateProfileName(auth.user.id, data.name) }, { headers: noStore });
  } catch (error) {
    if (error instanceof ContentBlockedError) {
      return contentBlockedResponse(error, noStore);
    }
    logger.error("request.failed", error, { method: "PATCH", route: "/api/account/profile" });
    return Response.json({ error: "Internal Server Error" }, { status: 500, headers: noStore });
  }
}
