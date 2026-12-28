import { requireAuth } from "@/lib/auth";
import { noStore, readAuthRequest } from "@/lib/auth-request";
import { logger } from "@/lib/logger";
import { PROFILE_PHOTO_MIME } from "@/lib/profile-photo";
import { profilePhotoSchema } from "@/schemas/auth";
import {
  deleteProfilePhoto,
  getProfilePhoto,
  InvalidProfilePhotoError,
  saveProfilePhoto,
} from "@/services/profile-service";

const route = "/api/account/photo";
const invalidPhoto = "That photo couldn’t be used. Choose another JPEG, PNG or WebP photo.";
/** Both apps send a photo of about 100 KB. */
const MAX_PHOTO_REQUEST_BYTES = 2 * 1024 * 1024;

function failed(error: unknown, method: string) {
  logger.error("request.failed", error, { method, route });
  return Response.json({ error: "Internal Server Error" }, { status: 500, headers: noStore });
}

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (auth.response) {
      return auth.response;
    }
    const photo = await getProfilePhoto(auth.user.id);
    if (!photo) {
      return Response.json({ error: "Photo not found" }, { status: 404, headers: noStore });
    }
    return new Response(new Uint8Array(photo.data), {
      headers: {
        "Content-Type": PROFILE_PHOTO_MIME,
        "Content-Length": String(photo.data.length),
        // The address carries the photo's version, and Vary keeps one account's photo from another's.
        "Cache-Control": new URL(request.url).searchParams.has("v") ? "private, max-age=31536000, immutable" : "private, no-cache",
        Vary: "Authorization, Cookie",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return failed(error, "GET");
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (auth.response) {
      return auth.response;
    }
    const { data, response } = await readAuthRequest(request, profilePhotoSchema, invalidPhoto, MAX_PHOTO_REQUEST_BYTES);
    if (response) {
      return response;
    }
    return Response.json({ user: await saveProfilePhoto(auth.user.id, data) }, { headers: noStore });
  } catch (error) {
    if (error instanceof InvalidProfilePhotoError) {
      return Response.json({ error: invalidPhoto }, { status: 400, headers: noStore });
    }
    return failed(error, "POST");
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (auth.response) {
      return auth.response;
    }
    return Response.json({ user: await deleteProfilePhoto(auth.user.id) }, { headers: noStore });
  } catch (error) {
    return failed(error, "DELETE");
  }
}
