import type { Metadata } from "next";
import type { ReactNode } from "react";

// The page runs in the browser, and only the server can name a tab.
export const metadata: Metadata = { title: "Signing in" };

export default function SsoCallbackLayout({ children }: { children: ReactNode }) {
  return children;
}
