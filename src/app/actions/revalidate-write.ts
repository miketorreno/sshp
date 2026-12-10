import { revalidatePath } from "next/cache";
import {
  writeImpact,
  type WriteCommand,
  type WriteContext,
} from "@/lib/write-impacts";

/**
 * Revalidates the server-rendered paths one command changed.
 *
 * The paths come from the same write-impact map the browser invalidates from, so
 * an action cannot revalidate a page the client forgets, or forget to revalidate
 * one the client re-reads.
 */
export function revalidateWrite(
  command: WriteCommand,
  context: WriteContext = {},
): void {
  for (const path of writeImpact(command, context).revalidatePaths) {
    revalidatePath(path);
  }
}
