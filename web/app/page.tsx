import { Show } from "@clerk/nextjs";
import { SignIn } from "@clerk/nextjs";
import { Suspense } from "react";

export default function Home() {
  return (
    <div className="flex flex-1 items-center justify-center">
      <Suspense>
        <Show when="signed-out">
          <SignIn />
        </Show>
        <Show when="signed-in">
          <p className="text-muted-foreground">
            Signed in. The shelf lands in P3.
          </p>
        </Show>
      </Suspense>
    </div>
  );
}
