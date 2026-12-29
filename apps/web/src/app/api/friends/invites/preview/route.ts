import { checkNativeRequestOrigin, getAuthenticatedUser } from "@/lib/auth";
import { noStore, readAuthRequest } from "@/lib/auth-request";
import { friendErrorResponse } from "@/lib/friends-request";
import { inviteTokenSchema } from "@/schemas/friends";
import { previewFriendInvite } from "@/services/friend-service";

/** Shows who sent an invite. It works signed out, because the link may be someone's first look at Pantry. */
export async function POST(request: Request) {
  try {
    const originResponse = checkNativeRequestOrigin(request);
    if (originResponse) {
      return originResponse;
    }
    const { data, response } = await readAuthRequest(request, inviteTokenSchema, "This invite link is incomplete. Ask your friend to send it again.");
    if (response) {
      return response;
    }
    const viewer = await getAuthenticatedUser(request);
    return Response.json(await previewFriendInvite(data.token, viewer?.id ?? null), { headers: noStore });
  } catch (error) {
    return friendErrorResponse(error, request, "/api/friends/invites/preview");
  }
}
