import type { ReactNode } from "react";

import { EntrancePanel } from "@/features/library3d/AnimationController/EntrancePanel";
import { LibraryBackdrop } from "@/features/library3d/SceneManager/LibraryBackdrop";

/** One canvas for every page before the shelf, so moving between them never reloads the library. */
export default function LibraryLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <LibraryBackdrop />
      <EntrancePanel>{children}</EntrancePanel>
    </>
  );
}
