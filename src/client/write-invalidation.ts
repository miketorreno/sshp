"use client";
import type { QueryClient } from "@tanstack/react-query";
import {
  writeImpact,
  type WriteCommand,
  type WriteContext,
} from "@/lib/write-impacts";

/**
 * The browser half of a write: after a command succeeds, forget exactly the reads
 * the map says it changed.
 *
 * The server half revalidates the same paths (`revalidateWrite`), so a screen
 * cannot be left holding a read that outlives the write it is showing.
 */
export async function invalidateWrite(
  queryClient: QueryClient,
  command: WriteCommand,
  context: WriteContext = {},
): Promise<void> {
  await Promise.all(
    writeImpact(command, context).queryKeys.map((queryKey) =>
      queryClient.invalidateQueries({ queryKey }),
    ),
  );
}
