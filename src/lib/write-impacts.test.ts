import { describe, expect, it } from "vitest";
import { queryKeys } from "@/lib/query-keys";
import { writeImpact, type WriteContext } from "@/lib/write-impacts";
import {
  APPOINTMENT_CALENDAR_PAGE,
  APPOINTMENT_LIST_PAGE,
} from "@/server/appointments/contract";
import { PATIENT_PAGES } from "@/server/patients/contract";
import { OUTPATIENTS_PAGE } from "@/server/visits/contract";

const PATIENT_ID = "patient-1";
const APPOINTMENT_ID = "appointment-1";
const VISIT_ID = "visit-1";

const CONTEXT: WriteContext = {
  patientId: PATIENT_ID,
  appointmentId: APPOINTMENT_ID,
  visitId: VISIT_ID,
};

const PATIENT_DETAIL = `/patients/${PATIENT_ID}`;
const VISIT_DETAIL = `/visits/${VISIT_ID}`;

const patientKeys = [
  queryKeys.patients.lists(),
  queryKeys.patients.admitted(),
  queryKeys.patients.reports(),
  queryKeys.patients.detail(PATIENT_ID),
];

const appointmentKeys = [
  queryKeys.appointments.lists(),
  queryKeys.appointments.detail(APPOINTMENT_ID),
];

const visitKeys = [
  queryKeys.visits.lists(),
  queryKeys.visits.detail(VISIT_ID),
];

const archiveKeys = queryKeys.archive.sections();

describe("write impacts", () => {
  describe("patients", () => {
    it.each(["createPatient", "updatePatient"] as const)(
      "%s revalidates the patient pages and forgets every patient read",
      (command) => {
        expect(writeImpact(command, CONTEXT)).toEqual({
          revalidatePaths: [...PATIENT_PAGES],
          queryKeys: patientKeys,
        });
      },
    );

    it("archiving a patient also forgets the archive, and the active reads it hides", () => {
      expect(writeImpact("archivePatient", CONTEXT)).toEqual({
        revalidatePaths: [...PATIENT_PAGES],
        queryKeys: [
          ...patientKeys,
          queryKeys.appointments.lists(),
          queryKeys.visits.lists(),
          archiveKeys,
        ],
      });
    });

    it("restoring a patient revalidates its detail page and reappears wherever an archive hid it", () => {
      expect(writeImpact("restorePatient", CONTEXT)).toEqual({
        revalidatePaths: [...PATIENT_PAGES, PATIENT_DETAIL],
        queryKeys: [
          ...patientKeys,
          queryKeys.appointments.lists(),
          queryKeys.visits.lists(),
          archiveKeys,
        ],
      });
    });
  });

  describe("appointments", () => {
    it.each(["createAppointment", "updateAppointment"] as const)(
      "%s revalidates the list and the calendar and forgets the appointment reads",
      (command) => {
        expect(writeImpact(command, CONTEXT)).toEqual({
          revalidatePaths: [
            APPOINTMENT_LIST_PAGE,
            APPOINTMENT_CALENDAR_PAGE,
          ],
          queryKeys: appointmentKeys,
        });
      },
    );

    it.each(["archiveAppointment", "restoreAppointment"] as const)(
      "%s changes both the active reads and the archive",
      (command) => {
        expect(writeImpact(command, CONTEXT)).toEqual({
          revalidatePaths: [
            APPOINTMENT_LIST_PAGE,
            APPOINTMENT_CALENDAR_PAGE,
          ],
          queryKeys: [...appointmentKeys, archiveKeys],
        });
      },
    );

    it("checking in revalidates Today's Outpatients and the visit it opens, and forgets both domains", () => {
      expect(writeImpact("checkInAppointment", CONTEXT)).toEqual({
        revalidatePaths: [
          APPOINTMENT_LIST_PAGE,
          APPOINTMENT_CALENDAR_PAGE,
          OUTPATIENTS_PAGE,
          VISIT_DETAIL,
        ],
        queryKeys: [...appointmentKeys, ...visitKeys],
      });
    });
  });

  describe("visits", () => {
    it.each(["createVisit", "updateVisit", "checkoutVisit"] as const)(
      "%s revalidates the clinic day and the visit, and forgets the visit reads",
      (command) => {
        expect(writeImpact(command, CONTEXT)).toEqual({
          revalidatePaths: [OUTPATIENTS_PAGE, VISIT_DETAIL],
          queryKeys: visitKeys,
        });
      },
    );

    it.each(["archiveVisit", "restoreVisit"] as const)(
      "%s changes both the active reads and the archive",
      (command) => {
        expect(writeImpact(command, CONTEXT)).toEqual({
          revalidatePaths: [OUTPATIENTS_PAGE, VISIT_DETAIL],
          queryKeys: [...visitKeys, queryKeys.patients.reports(), archiveKeys],
        });
      },
    );
  });

  describe("vitals", () => {
    it("recording vitals forgets the visit reads the reading appears in", () => {
      expect(writeImpact("addVitals", CONTEXT)).toEqual({
        revalidatePaths: [VISIT_DETAIL],
        queryKeys: visitKeys,
      });
    });

    it.each(["archiveVitals", "restoreVitals"] as const)(
      "%s changes both the visit reads and the archive",
      (command) => {
        expect(writeImpact(command, CONTEXT)).toEqual({
          revalidatePaths: [VISIT_DETAIL],
          queryKeys: [...visitKeys, archiveKeys],
        });
      },
    );
  });

  describe("orders", () => {
    it.each([
      "requestLabOrder",
      "requestImagingOrder",
      "requestMedicationOrder",
    ] as const)("%s forgets only the visit it was requested in", (command) => {
      expect(writeImpact(command, CONTEXT)).toEqual({
        revalidatePaths: [VISIT_DETAIL],
        queryKeys: [queryKeys.visits.detail(VISIT_ID)],
      });
    });

    it.each([
      "archiveLabOrder",
      "archiveImagingOrder",
      "archiveMedicationOrder",
      "restoreLabOrder",
      "restoreImagingOrder",
      "restoreMedicationOrder",
    ] as const)("%s changes both the visit read and the archive", (command) => {
      expect(writeImpact(command, CONTEXT)).toEqual({
        revalidatePaths: [VISIT_DETAIL],
        queryKeys: [queryKeys.visits.detail(VISIT_ID), archiveKeys],
      });
    });
  });

  it("omits an absent id rather than inventing a path", () => {
    expect(writeImpact("restorePatient", {})).toMatchObject({
      revalidatePaths: [...PATIENT_PAGES],
    });
    expect(writeImpact("checkInAppointment", {})).toMatchObject({
      revalidatePaths: [
        APPOINTMENT_LIST_PAGE,
        APPOINTMENT_CALENDAR_PAGE,
        OUTPATIENTS_PAGE,
      ],
    });
    expect(writeImpact("archiveVisit", {})).toMatchObject({
      revalidatePaths: [OUTPATIENTS_PAGE],
    });
  });
});
