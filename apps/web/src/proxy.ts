import { NextResponse, type NextRequest } from "next/server";

import { clearSessionCookie, getSessionToken } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { getSessionUser } from "@/services/auth-service";

const publicPaths = new Set(["/sign-in", "/sign-up"]);
// Password help must open whether or not this browser is signed in.
const passwordPaths = new Set(["/forgot-password", "/reset-password"]);

function isPublicPath(pathname: string) {
  return publicPaths.has(pathname);
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = getSessionToken(request);

  return handlePageAuth(request, pathname, token);
}

function redirectWithClearedSession(request: NextRequest, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";

  const response = NextResponse.redirect(url);
  response.headers.set("Set-Cookie", clearSessionCookie());

  return response;
}

async function handlePageAuth(
  request: NextRequest,
  pathname: string,
  token: string | null,
) {
  let user = null;
  try {
    user = token ? await getSessionUser(token) : null;
  } catch (error) {
    logger.error("proxy.session_check_failed", error);
    return new NextResponse("Service Unavailable", { status: 503 });
  }

  if (!user && !isPublicPath(pathname) && !passwordPaths.has(pathname)) {
    if (token) {
      return redirectWithClearedSession(request, "/sign-in");
    }

    const url = request.nextUrl.clone();
    url.pathname = "/sign-in";
    url.search = "";

    return NextResponse.redirect(url);
  }

  if (user && isPublicPath(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";

    return NextResponse.redirect(url);
  }

  if (!user && token) {
    const response = NextResponse.next();
    response.headers.set("Set-Cookie", clearSessionCookie());
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/recipes/:path*",
    "/meal-planner/:path*",
    "/pantry/:path*",
    "/grocery-list/:path*",
    "/sign-in",
    "/sign-up",
    "/forgot-password",
    "/reset-password",
    "/account",
  ],
};
