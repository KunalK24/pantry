import { noStore } from "@/lib/auth-request";
import { withFriendAuth, withId } from "@/lib/friends-request";
import { PROFILE_PHOTO_MIME } from "@/lib/profile-photo";
import { personIdSchema } from "@/schemas/friends";
import { getFriendPhoto } from "@/services/friend-service";

export function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withFriendAuth(request, "/api/friends/[id]/photo", async (userId) => withId((await params).id, personIdSchema, async (id) => {
    const photo = await getFriendPhoto(userId, id);
    if (!photo) {
      return Response.json({ error: "Photo not found" }, { status: 404, headers: noStore });
    }
    return new Response(new Uint8Array(photo.data), {
      headers: {
        "Content-Type": PROFILE_PHOTO_MIME,
        "Content-Length": String(photo.data.length),
        // A day rather than for good, so a removed friend's photo does not linger.
        "Cache-Control": new URL(request.url).searchParams.has("v") ? "private, max-age=86400" : "private, no-cache",
        Vary: "Authorization, Cookie",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }));
}
