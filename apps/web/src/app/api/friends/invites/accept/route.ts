import { noStore, readAuthRequest } from "@/lib/auth-request";
import { withFriendAuth } from "@/lib/friends-request";
import { inviteTokenSchema } from "@/schemas/friends";
import { acceptFriendInvite } from "@/services/friend-service";

export function POST(request: Request) {
  return withFriendAuth(request, "/api/friends/invites/accept", async (userId) => {
    const { data, response } = await readAuthRequest(request, inviteTokenSchema, "This invite link is incomplete. Ask your friend to send it again.");
    return response ?? Response.json({ friend: await acceptFriendInvite(userId, data.token) }, { headers: noStore });
  });
}
