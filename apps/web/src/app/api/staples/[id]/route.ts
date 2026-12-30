import { requireAuth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { stapleIdSchema } from "@/schemas/staple";
import { removeStaple } from "@/services/staple-service";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(request);
  if (auth.response) {
    return auth.response;
  }

  const id = stapleIdSchema.safeParse((await context.params).id);
  if (!id.success) {
    return Response.json({ error: "Invalid staple ID" }, { status: 400 });
  }

  try {
    return Response.json(await removeStaple(auth.user.id, id.data));
  } catch (error) {
    logger.error("request.failed", error, { method: "DELETE", route: "/api/staples/[id]" });
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
