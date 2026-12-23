import { redirect } from "next/navigation";

// proxy.ts redirects "/" before this renders (shelf if signed in, sign-in
// otherwise). This is only the fallback if the proxy is ever bypassed.
export default function Home() {
  redirect("/sign-in");
}
