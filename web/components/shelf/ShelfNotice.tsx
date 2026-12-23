import { BookOpen } from "lucide-react";
import Link from "next/link";

import { Button, buttonClasses } from "@/components/auth/fields";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { cn } from "@/lib/utils";

/* Error and empty states. Never red: a shelf that didn't load is a pause,
   not an alarm. The raw status is kept for screen readers only. */

const COPY = {
  session: ["Your session has ended.", "Sign in again and your shelf will be right where you left it."],
  network: ["The library isn't answering.", "We couldn't reach your books just now. Give it a moment and try again."],
  server: ["Your shelf didn't open.", "Something went wrong on our side. Try again in a moment."],
  empty: ["No books on the shelf yet.", "Books you add will stand here. Adding your own arrives soon."],
} as const;

export function ShelfNotice({
  kind,
  status,
  onRetry,
}: {
  kind: keyof typeof COPY;
  status?: number;
  onRetry?: () => void;
}) {
  const [title, body] = COPY[kind];
  return (
    <div className="mx-auto w-full max-w-[28rem] px-5 py-24">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <BookOpen className="size-5 text-muted-foreground" />
          </EmptyMedia>
          <EmptyTitle className="font-serif text-[1.375rem] font-normal">{title}</EmptyTitle>
          <EmptyDescription>
            {body}
            {status !== undefined && <span className="sr-only"> Status {status}.</span>}
          </EmptyDescription>
        </EmptyHeader>
        {kind === "session" && (
          <EmptyContent>
            <Link href="/sign-in" className={cn(buttonClasses("primary"), "w-auto px-5")}>
              Sign in again
            </Link>
          </EmptyContent>
        )}
        {(kind === "network" || kind === "server") && onRetry && (
          <EmptyContent>
            <Button variant="quiet" className="w-auto px-5" onClick={onRetry}>
              Try again
            </Button>
          </EmptyContent>
        )}
      </Empty>
    </div>
  );
}
