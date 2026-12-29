import { noStore } from "@/lib/auth-request";
import { withFriendAuth } from "@/lib/friends-request";
import { createFriendInvite } from "@/services/friend-service";

export function POST(request: Request) {
  return withFriendAuth(request, "/api/friends/invites", async (userId) =>
    Response.json(await createFriendInvite(userId), { status: 201, headers: noStore }));
}
