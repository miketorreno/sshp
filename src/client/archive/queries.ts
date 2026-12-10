"use client";
import {
  queryOptions,
  useQuery,
  type QueryClient,
} from "@tanstack/react-query";
import { invalidateWrite } from "@/client/write-invalidation";
import { apiGet } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import type { WriteCommand, WriteContext } from "@/lib/write-impacts";
import {
  archiveApiPaths,
  type ArchiveListQuery,
  type ArchiveSectionKey,
} from "@/server/archive/contract";
import type { ArchivePage } from "@/server/archive/dto";
import type { ArchivedAppointmentDto } from "@/server/appointments/dto";
import type { ArchivedPatientDto } from "@/server/patients/dto";
import type {
  ArchivedOrderDto,
  ArchivedVisitDto,
  ArchivedVitalsDto,
} from "@/server/visits/dto";

/**
 * The browser read surface for the archive. One read, asked for by section: the
 * archive is one screen with five lists on it, and each section answers the same
 * two questions — which archived records are there, and what stands between a reader
 * and the restore they want.
 *
 * The row type follows from the section, so a screen cannot ask for patients and
 * read them as orders: the section key names both the path and the shape.
 */

type ArchiveRowBySection = {
  patients: ArchivedPatientDto;
  appointments: ArchivedAppointmentDto;
  visits: ArchivedVisitDto;
  vitals: ArchivedVitalsDto;
  orders: ArchivedOrderDto;
};

export const archiveQueries = {
  section: <S extends ArchiveSectionKey>(
    section: S,
    query: ArchiveListQuery = {},
  ) =>
    queryOptions({
      queryKey: queryKeys.archive.section(section, query),
      queryFn: ({ signal }) =>
        apiGet<ArchivePage<ArchiveRowBySection[S]>>(
          archiveApiPaths.list(section, query),
          { signal },
        ),
    }),
};

/**
 * One section's page of archived records.
 *
 * Sections a role may not read are never asked for: the archive screen filters its
 * sections by permission before it renders, so there is no `enabled` flag here. A
 * read that was already refused once is a failure on every render, and the screen
 * that must not offer it does not have it.
 */
export const useArchivedRecords = <S extends ArchiveSectionKey>(
  section: S,
  query: ArchiveListQuery = {},
) => useQuery(archiveQueries.section(section, query));

/**
 * What a restored record puts back into the normal clinical reads.
 *
 * A restore is a write to the record's own domain, not only to the archive: an
 * order comes back to the visit it was read in, and a patient comes back to every
 * list that had stopped counting them. The section the row was restored from is what
 * says which reads changed.
 */
export type RestoredArchiveRecord =
  | { section: "patients"; id: string }
  | { section: "appointments"; id: string }
  | { section: "visits"; id: string }
  | { section: "vitals"; visitId: string }
  | { section: "orders"; visitId: string };

/**
 * Which restore command a section's rows run.
 *
 * A restore is a write to the record's own domain, so it goes through the same map
 * as the command did: the map already knows that bringing a visit back changes the
 * report's figures and that bringing a patient back unblocks their appointments
 * and visits.
 */
const RESTORE_COMMAND: Record<ArchiveSectionKey, WriteCommand> = {
  patients: "restorePatient",
  appointments: "restoreAppointment",
  visits: "restoreVisit",
  vitals: "restoreVitals",
  orders: "restoreLabOrder",
};

function restoredContext(restored: RestoredArchiveRecord): WriteContext {
  switch (restored.section) {
    case "patients":
      return { patientId: restored.id };
    case "appointments":
      return { appointmentId: restored.id };
    case "visits":
      return { visitId: restored.id };
    case "vitals":
    case "orders":
      return { visitId: restored.visitId };
  }
}

/**
 * A restore takes one row out of the archive, and every section can be standing
 * behind it: bringing a visit back unblocks the readings and orders taken during it,
 * and bringing a patient back unblocks all of them at once. So a restore forgets
 * every archive read rather than the one it named — the alternative is a list whose
 * rows still say "restore the visit first" seconds after the visit came back.
 *
 * It forgets the clinical reads the restored record reappears in too, or the archive
 * would say the record is back while the visit it belongs to still shows it missing.
 */
export async function invalidateArchiveWrites(
  queryClient: QueryClient,
  restored: RestoredArchiveRecord,
): Promise<void> {
  await invalidateWrite(
    queryClient,
    RESTORE_COMMAND[restored.section],
    restoredContext(restored),
  );
}
