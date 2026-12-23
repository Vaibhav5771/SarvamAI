"use client";

import { useRouter } from "next/navigation";

export const AFTER_AUTH_PATH = "/shelf";

/** The `navigate` callback for `finalize()`. `decorateUrl` keeps Safari ITP
 *  happy and may hand back an absolute URL, which the router can't push. */
export function useAfterAuth() {
  const router = useRouter();
  return ({ decorateUrl }: { decorateUrl: (url: string) => string }) => {
    const url = decorateUrl(AFTER_AUTH_PATH);
    if (url.startsWith("http")) window.location.href = url;
    else router.push(url);
  };
}
