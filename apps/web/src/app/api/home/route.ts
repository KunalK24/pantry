import { requireAuth } from "@/lib/auth";
import { homeQuerySchema } from "@/schemas/list-page";
import { getHome } from "@/services/home-service";

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.response) { return auth.response; }

  const query = homeQuerySchema.safeParse({ date: new URL(request.url).searchParams.get("date") });
  if (!query.success) { return Response.json({ error: "Invalid date" }, { status: 400 }); }

  try {
    return Response.json(await getHome(auth.user.id, query.data.date));
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
