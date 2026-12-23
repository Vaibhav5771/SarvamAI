"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { ReaderShell } from "@/components/reader/ReaderShell";

function ReadPageContent() {
  const { bookId } = useParams<{ bookId: string }>();
  // ?page=N (from the shelf, or a memory row) opens the book there.
  const pageParam = Number(useSearchParams().get("page"));
  const startPage = Number.isInteger(pageParam) && pageParam >= 1 ? pageParam : null;

  return <ReaderShell bookId={bookId} startPage={startPage} />;
}

export default function ReadPage() {
  return (
    <Suspense>
      <ReadPageContent />
    </Suspense>
  );
}
