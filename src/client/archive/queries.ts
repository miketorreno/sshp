"use client";
import {
  queryOptions,
  useQuery,
  type QueryClient,
} from "@tanstack/react-query";
import { invalidateAppointmentWrites } from "@/client/appointments/queries";
import { invalidatePatientWrites } from "@/client/patients/queries";
import { invalidateVisitWrites } from "@/client/visits/queries";
import { apiGet } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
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
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.archive.sections() }),
    invalidateRestoredReads(queryClient, restored),
  ]);
}

/**
 * The reads one restored record reappears in.
 *
 * A domain's own invalidation is reused rather than restated, so a restore cannot
 * forget a read that the domain's other writes remember. What a restore adds is what
 * an ordinary write does not do: bringing a record back is what un-hides the records
 * that were inactive beneath it.
 */
async function invalidateRestoredReads(
  queryClient: QueryClient,
  restored: RestoredArchiveRecord,
): Promise<void> {
  switch (restored.section) {
    case "patients":
      await Promise.all([
        invalidatePatientWrites(queryClient, restored.id),
        // The patient's visits and appointments were inactive only because their
        // patient was archived, so restoring the patient puts both lists back.
        queryClient.invalidateQueries({
          queryKey: queryKeys.appointments.lists(),
        }),
        queryClient.invalidateQueries({ queryKey: queryKeys.visits.lists() }),
      ]);
      return;
    case "appointments":
      await invalidateAppointmentWrites(queryClient, restored.id);
      return;
    case "visits":
      await Promise.all([
        invalidateVisitWrites(queryClient, restored.id),
        // A visit is what "patients seen" is counted from, so a restored visit can
        // change the report's figures without changing a patient row.
        queryClient.invalidateQueries({
          queryKey: queryKeys.patients.reports(),
        }),
      ]);
      return;
    case "vitals":
      // A reading is both part of the visit's detail read and the latest reading on
      // the patient-history list, so a restore changes both.
      await invalidateVisitWrites(queryClient, restored.visitId);
      return;
    case "orders":
      // An order is read inside its visit and nowhere else, so only the visit's
      // detail read has to be forgotten.
      await queryClient.invalidateQueries({
        queryKey: queryKeys.visits.detail(restored.visitId),
      });
      return;
  }
}
