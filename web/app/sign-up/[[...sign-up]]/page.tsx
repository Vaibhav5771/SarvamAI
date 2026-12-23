import { AuthShell } from "@/components/auth/AuthShell";
import { SignUpFlow } from "@/components/auth/SignUpFlow";

export default function SignUpPage() {
  return (
    <AuthShell>
      <SignUpFlow />
    </AuthShell>
  );
}
