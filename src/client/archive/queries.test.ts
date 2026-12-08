import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import {
  invalidateArchiveWrites,
  type RestoredArchiveRecord,
} from "@/client/archive/queries";
import { queryKeys } from "@/lib/query-keys";

type Seeded = [readonly unknown[], string];

/** A cache holding every seeded read, and the labels of those a restore forgets. */
function cacheWith(seeded: Seeded[]) {
  const queryClient = new QueryClient();

  for (const [key] of seeded) queryClient.setQueryData(key, "cached");

  return {
    queryClient,
    async invalidatedBy(restored: RestoredArchiveRecord) {
      await invalidateArchiveWrites(queryClient, restored);

      return seeded
        .filter(([key]) => queryClient.getQueryState(key)?.isInvalidated)
        .map(([, label]) => label);
    },
  };
}

describe("archive write invalidation", () => {
  it("forgets every section, because a restore unblocks the sections below it", async () => {
    const cache = cacheWith([
      [
        queryKeys.archive.section("patients", { page: 1, limit: 20 }),
        "patients",
      ],
      [
        queryKeys.archive.section("visits", { page: 3, limit: 20 }),
        "visits, later page",
      ],
      // Restoring a visit takes its readings and orders with it out of the refusal
      // that says "restore the visit first", so those two sections change without
      // either of them being the row that was restored.
      [queryKeys.archive.section("vitals", { page: 1, limit: 20 }), "vitals"],
      [queryKeys.archive.section("orders", { page: 1, limit: 20 }), "orders"],
      [queryKeys.patients.list({ page: 1 }), "a patient list"],
    ]);

    expect(
      await cache.invalidatedBy({ section: "orders", visitId: "visit-1" }),
    ).toEqual(["patients", "visits, later page", "vitals", "orders"]);
  });

  it("restoring an order forgets the visit it was read in, and no other visit", async () => {
    const cache = cacheWith([
      [queryKeys.archive.section("orders", { page: 1, limit: 20 }), "orders"],
      [queryKeys.visits.list({ patientId: "patient-1" }), "a visit list"],
      [queryKeys.visits.detail("visit-1"), "ordered visit"],
      [queryKeys.visits.detail("visit-2"), "another visit"],
      [queryKeys.patients.list({ page: 1 }), "a patient read"],
    ]);

    expect(
      await cache.invalidatedBy({ section: "orders", visitId: "visit-1" }),
    ).toEqual(["orders", "ordered visit"]);
  });

  it("restoring a reading forgets the visit it was taken during", async () => {
    const cache = cacheWith([
      [queryKeys.archive.section("vitals", { page: 1, limit: 20 }), "vitals"],
      [
        queryKeys.visits.list({ patientId: "patient-1" }),
        "the patient's visits",
      ],
      [queryKeys.visits.detail("visit-1"), "read visit"],
      [queryKeys.visits.detail("visit-2"), "another visit"],
    ]);

    expect(
      await cache.invalidatedBy({ section: "vitals", visitId: "visit-1" }),
    ).toEqual(["vitals", "the patient's visits", "read visit"]);
  });

  it("restoring a visit forgets the visit lists and its own detail", async () => {
    const cache = cacheWith([
      [queryKeys.archive.section("visits", { page: 1, limit: 20 }), "visits"],
      [
        queryKeys.visits.list({ patientId: "patient-1" }),
        "the patient's visits",
      ],
      [queryKeys.visits.detail("visit-1"), "restored visit"],
      [queryKeys.visits.detail("visit-2"), "another visit"],
      [queryKeys.patients.report("month"), "the patient report"],
    ]);

    expect(
      await cache.invalidatedBy({ section: "visits", id: "visit-1" }),
    ).toEqual([
      "visits",
      "the patient's visits",
      "restored visit",
      "the patient report",
    ]);
  });

  it("restoring a patient forgets every clinical read a patient appears in", async () => {
    const cache = cacheWith([
      [
        queryKeys.archive.section("patients", { page: 1, limit: 20 }),
        "patients",
      ],
      [queryKeys.patients.list({ page: 1 }), "the patient list"],
      [queryKeys.patients.list({ search: "ada" }), "a search page"],
      [queryKeys.patients.admitted(), "admitted"],
      [queryKeys.patients.report("month"), "the report"],
      [queryKeys.patients.detail("patient-1"), "restored patient"],
      [queryKeys.patients.detail("patient-2"), "another patient"],
      [queryKeys.appointments.list({ page: 1 }), "the appointment list"],
      [
        queryKeys.visits.list({ patientId: "patient-1" }),
        "the patient's visits",
      ],
    ]);

    expect(
      await cache.invalidatedBy({ section: "patients", id: "patient-1" }),
    ).toEqual([
      "patients",
      "the patient list",
      "a search page",
      "admitted",
      "the report",
      "restored patient",
      "the appointment list",
      "the patient's visits",
    ]);
  });

  it("restoring an appointment forgets the appointment lists and its own detail", async () => {
    const cache = cacheWith([
      [
        queryKeys.archive.section("appointments", { page: 1, limit: 20 }),
        "appointments",
      ],
      [queryKeys.appointments.list({ page: 1 }), "the appointment list"],
      [queryKeys.appointments.detail("appointment-1"), "restored appointment"],
      [queryKeys.appointments.detail("appointment-2"), "another appointment"],
    ]);

    expect(
      await cache.invalidatedBy({
        section: "appointments",
        id: "appointment-1",
      }),
    ).toEqual(["appointments", "the appointment list", "restored appointment"]);
  });
});
