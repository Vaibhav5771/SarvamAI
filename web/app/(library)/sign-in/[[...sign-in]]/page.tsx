import type { Metadata } from "next";

import { LogIn } from "@/components/auth/LogIn";

export const metadata: Metadata = { title: "Log in" };

export default function SignInPage() {
  return <LogIn />;
}
