import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { safeInternalPath } from "./lib/safe-redirect";

export function middleware(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  for (const key of ["redirect", "returnTo", "next", "callbackUrl"]) {
    const value = searchParams.get(key);
    if (value && !safeInternalPath(value)) {
      const url = request.nextUrl.clone();
      url.searchParams.delete(key);
      return NextResponse.redirect(url);
    }
  }

  const response = NextResponse.next();
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
