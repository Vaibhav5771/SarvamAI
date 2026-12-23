import type { Metadata } from "next";

import { ShelfView } from "@/components/shelf/ShelfView";

export const metadata: Metadata = { title: "Your shelf · Smriti" };

export default function ShelfPage() {
  return <ShelfView />;
}
