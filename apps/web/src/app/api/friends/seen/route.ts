import { withFriendAuth } from "@/lib/friends-request";
import { markFriendsSeen } from "@/services/friend-service";

export function POST(request: Request) {
  return withFriendAuth(request, "/api/friends/seen", async (userId) => {
    await markFriendsSeen(userId);
    return new Response(null, { status: 204 });
  });
}
