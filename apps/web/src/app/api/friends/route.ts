import { noStore } from "@/lib/auth-request";
import { withFriendAuth } from "@/lib/friends-request";
import { listFriends } from "@/services/friend-service";

export function GET(request: Request) {
  return withFriendAuth(request, "/api/friends", async (userId) => Response.json(await listFriends(userId), { headers: noStore }));
}
