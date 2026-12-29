import { readAuthRequest } from "@/lib/auth-request";
import { withFriendAuth } from "@/lib/friends-request";
import { reportSchema } from "@/schemas/friends";
import { sendReport } from "@/services/report-service";

export function POST(request: Request) {
  return withFriendAuth(request, "/api/friends/reports", async (userId) => {
    const { data, response } = await readAuthRequest(request, reportSchema, "Choose what’s wrong, then send the report.");
    if (response) {
      return response;
    }
    await sendReport(userId, data);
    return new Response(null, { status: 204 });
  });
}
