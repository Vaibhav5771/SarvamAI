import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

// Everything protected except the landing page, the auth pages, and the
// SSO hand-off (those must stay reachable or no one could ever sign in).
const isPublicRoute = createRouteMatcher(["/", "/sign-in(.*)", "/sign-up(.*)", "/sso-callback(.*)"]);
const isAuthPage = createRouteMatcher(["/sign-in(.*)", "/sign-up(.*)"]);

export default clerkMiddleware(async (auth, req) => {
  const { userId } = await auth();

  // "/" is the arrival page, outside the library door. Readers already inside go to their shelf.
  if (userId && req.nextUrl.pathname === "/") {
    return NextResponse.redirect(new URL("/shelf", req.url));
  }
  // A signed-in reader on an auth page would hit "session already exists".
  if (userId && isAuthPage(req)) {
    return NextResponse.redirect(new URL("/shelf", req.url));
  }
  if (!isPublicRoute(req)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest|glb)).*)",
    "/(api|trpc)(.*)",
  ],
};
