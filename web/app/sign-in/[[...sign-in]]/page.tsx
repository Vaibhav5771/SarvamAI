import { AuthShell } from "@/components/auth/AuthShell";
import { SignInFlow } from "@/components/auth/SignInFlow";

export default function SignInPage() {
  return (
    <AuthShell>
      <SignInFlow />
    </AuthShell>
  );
}
