"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  invalidateArchiveWrites,
  type RestoredArchiveRecord,
} from "@/client/archive/queries";
import type { ActionResult } from "@/lib/action-result";
import {
  restoreBlockedCopy,
  type ArchiveSectionKey,
} from "@/server/archive/contract";
import type { ArchivedAppointmentDto } from "@/server/appointments/dto";
import type { ArchivedPatientDto } from "@/server/patients/dto";
import type {
  ArchivedOrderDto,
  ArchivedVisitDto,
  ArchivedVitalsDto,
} from "@/server/visits/dto";

/**
 * Restoring from the archive.
 *
 * The command a row needs differs per section — a reading and an order are
 * addressed by the visit they belong to as well as by their own id — so each
 * section's button passes the command it means to run, and this holds the one
 * thing all five answers the same way: what the reader is told.
 *
 * The hook is told which section it restores from, so it knows what the restored
 * record belongs to and forgets the clinical reads it reappears in along with the
 * archive: the visit page is the one the order was missing from, not the visit
 * section of the archive.
 *
 * A refusal names what stands in the way rather than repeating "not found". The read
 * already said which ancestor is still archived, and naming it is the difference
 * between an instruction and a dead end.
 */

/** The archived row each section restores, so the section names the row's shape. */
type RestorableBySection = {
  patients: ArchivedPatientDto;
  appointments: ArchivedAppointmentDto;
  visits: ArchivedVisitDto;
  vitals: ArchivedVitalsDto;
  orders: ArchivedOrderDto;
};

export function useArchiveRestorer<S extends ArchiveSectionKey>(
  title: string,
  section: S,
) {
  const queryClient = useQueryClient();
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [isRestoring, startTransition] = useTransition();

  /**
   * One restore at a time across the section: two would be two writes racing for
   * the same archive, and the reader is told about neither. `restoringId` is the
   * row to wait on, so one button says "Restoring" while the rest say nothing.
   */
  const restore = (
    row: RestorableBySection[S],
    run: () => Promise<ActionResult<unknown>>,
  ) => {
    if (isRestoring) return;

    setRestoringId(row.id);
    startTransition(async () => {
      const result = await run();

      if (!result.ok) {
        toast.error(
          restoreBlockedCopy(row.restoreBlockedBy) ?? result.error.message,
        );
      } else {
        toast.success(`${title} record restored`);
        await invalidateArchiveWrites(
          queryClient,
          restoredRecord(section, row),
        );
      }

      setRestoringId(null);
    });
  };

  // The id is only meaningful while the transition is running: between the write
  // landing and the re-read finishing, the row is either gone or unblocked, so a
  // lingering id would leave a button waiting on a record that is no longer there.
  return { restoringId: isRestoring ? restoringId : null, restore };
}

/**
 * Which record the section just restored, addressed the way its domain reads it.
 *
 * A reading and an order are read through the visit they belong to; everything else
 * is read by its own id. The section is what decides, so the caller cannot forget to
 * pass the visit an order came from.
 */
function restoredRecord(
  section: ArchiveSectionKey,
  row: RestorableBySection[ArchiveSectionKey],
): RestoredArchiveRecord {
  switch (section) {
    case "vitals":
    case "orders":
      // Only the two records read through a visit carry one. The section and the
      // row type are bound together by `useArchiveRestorer`, so the row here is
      // always one of these two even though the helper sees the whole union.
      return {
        section,
        visitId: (row as RestorableBySection["vitals" | "orders"]).visitId,
      };
    case "patients":
    case "appointments":
    case "visits":
      return { section, id: row.id };
  }
}
