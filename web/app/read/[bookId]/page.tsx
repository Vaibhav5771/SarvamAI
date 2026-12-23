"use client";

import { useParams } from "next/navigation";
import { Suspense, useState } from "react";

import { PageCanvas } from "@/components/reader/PageCanvas";
import { ConversationRail } from "@/components/rails/ConversationRail";
import { HistoryRail } from "@/components/rails/HistoryRail";

function ReadPageContent() {
  const { bookId } = useParams<{ bookId: string }>();
  const [selectedText, setSelectedText] = useState<string | null>(null);

  return (
    <div className="grid flex-1 grid-cols-[160px_minmax(560px,1fr)_220px]">
      <HistoryRail />
      <div className="flex min-w-0 items-center justify-center p-4">
        <PageCanvas bookId={bookId} onSelect={setSelectedText} />
      </div>
      <ConversationRail selectedText={selectedText} />
    </div>
  );
}

export default function ReadPage() {
  return (
    <Suspense>
      <ReadPageContent />
    </Suspense>
  );
}
