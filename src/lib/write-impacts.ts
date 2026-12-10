import { queryKeys } from "@/lib/query-keys";
import {
  APPOINTMENT_CALENDAR_PAGE,
  APPOINTMENT_LIST_PAGE,
} from "@/server/appointments/contract";
import { PATIENT_PAGES, patientPage } from "@/server/patients/contract";
import { OUTPATIENTS_PAGE, visitPage } from "@/server/visits/contract";

/**
 * What one successful write changes, on both sides of the transport.
 *
 * A server action revalidates the server-rendered paths so the next render reads
 * the write; the browser invalidates the React Query keys so the reads already on
 * screen do too. Keeping both in one map is what stops the two lists drifting:
 * a path added in an action cannot forget its browser counterpart, because there
 * is only one place to add either.
 *
 * The map is pure: it names paths and keys, and knows nothing about `next/cache`
 * or a query client.
 */

export type WriteContext = {
  patientId?: string;
  appointmentId?: string;
  visitId?: string;
};

export type WriteImpact = {
  /** Server-rendered paths a successful command revalidates. */
  revalidatePaths: readonly string[];
  /** Browser query-key prefixes a successful command invalidates. */
  queryKeys: readonly (readonly unknown[])[];
};

type Impact = (context: WriteContext) => WriteImpact;

function patientQueryKeys(patientId?: string): readonly (readonly unknown[])[] {
  return [
    queryKeys.patients.lists(),
    queryKeys.patients.admitted(),
    queryKeys.patients.reports(),
    ...(patientId ? [queryKeys.patients.detail(patientId)] : []),
  ];
}

function appointmentQueryKeys(
  appointmentId?: string,
): readonly (readonly unknown[])[] {
  return [
    queryKeys.appointments.lists(),
    ...(appointmentId
      ? [queryKeys.appointments.detail(appointmentId)]
      : []),
  ];
}

function visitQueryKeys(visitId?: string): readonly (readonly unknown[])[] {
  return [
    queryKeys.visits.lists(),
    ...(visitId ? [queryKeys.visits.detail(visitId)] : []),
  ];
}

function visitPaths(visitId?: string): readonly string[] {
  return [OUTPATIENTS_PAGE, ...(visitId ? [visitPage(visitId)] : [])];
}

function orderPaths(visitId?: string): readonly string[] {
  return visitId ? [visitPage(visitId)] : [];
}

function orderQueryKeys(visitId?: string): readonly (readonly unknown[])[] {
  return visitId ? [queryKeys.visits.detail(visitId)] : [];
}

const normalPatientWrite: Impact = ({ patientId }) => ({
  revalidatePaths: [...PATIENT_PAGES],
  queryKeys: patientQueryKeys(patientId),
});

/**
 * Archiving hides a record from the active reads and adds it to the archive, so
 * both sides are forgotten. A patient's appointments and visits are hidden with
 * them, because their reads exclude a record whose patient is archived.
 */
const archivedPatientWrite: Impact = ({ patientId }) => ({
  revalidatePaths: [...PATIENT_PAGES],
  queryKeys: [
    ...patientQueryKeys(patientId),
    queryKeys.appointments.lists(),
    queryKeys.visits.lists(),
    queryKeys.archive.sections(),
  ],
});

/** A restore reverses the archive, so it changes the same reads in both directions. */
const restoredPatientWrite: Impact = (context) => ({
  revalidatePaths: [
    ...PATIENT_PAGES,
    ...(context.patientId ? [patientPage(context.patientId)] : []),
  ],
  queryKeys: archivedPatientWrite(context).queryKeys,
});

const normalAppointmentWrite: Impact = ({ appointmentId }) => ({
  revalidatePaths: [APPOINTMENT_LIST_PAGE, APPOINTMENT_CALENDAR_PAGE],
  queryKeys: appointmentQueryKeys(appointmentId),
});

const archivedAppointmentWrite: Impact = ({ appointmentId }) => ({
  revalidatePaths: [APPOINTMENT_LIST_PAGE, APPOINTMENT_CALENDAR_PAGE],
  queryKeys: [
    ...appointmentQueryKeys(appointmentId),
    queryKeys.archive.sections(),
  ],
});

/**
 * A check-in ends in the visit it opens, so it changes the appointment, the visit,
 * and the clinic day the visit joins. The caller passes the new visit's id from
 * the command result.
 */
const checkInAppointmentWrite: Impact = ({ appointmentId, visitId }) => ({
  revalidatePaths: [
    APPOINTMENT_LIST_PAGE,
    APPOINTMENT_CALENDAR_PAGE,
    OUTPATIENTS_PAGE,
    ...(visitId ? [visitPage(visitId)] : []),
  ],
  queryKeys: [
    ...appointmentQueryKeys(appointmentId),
    ...visitQueryKeys(visitId),
  ],
});

const normalVisitWrite: Impact = ({ visitId }) => ({
  revalidatePaths: visitPaths(visitId),
  queryKeys: visitQueryKeys(visitId),
});

/**
 * A visit's archive status also changes the report's "patients seen" figures, so
 * that active read is forgotten in both directions.
 */
const archivedVisitWrite: Impact = ({ visitId }) => ({
  revalidatePaths: visitPaths(visitId),
  queryKeys: [
    ...visitQueryKeys(visitId),
    queryKeys.patients.reports(),
    queryKeys.archive.sections(),
  ],
});

const normalVitalsWrite: Impact = ({ visitId }) => ({
  revalidatePaths: orderPaths(visitId),
  queryKeys: visitQueryKeys(visitId),
});

const archivedVitalsWrite: Impact = ({ visitId }) => ({
  revalidatePaths: orderPaths(visitId),
  queryKeys: [...visitQueryKeys(visitId), queryKeys.archive.sections()],
});

const requestOrderWrite: Impact = ({ visitId }) => ({
  revalidatePaths: orderPaths(visitId),
  queryKeys: orderQueryKeys(visitId),
});

/**
 * An order is read inside its visit and nowhere else, so archiving or restoring
 * one changes the visit's detail read and the archive, not the visit list.
 */
const archivedOrderWrite: Impact = ({ visitId }) => ({
  revalidatePaths: orderPaths(visitId),
  queryKeys: [...orderQueryKeys(visitId), queryKeys.archive.sections()],
});

export const writeImpacts = {
  createPatient: normalPatientWrite,
  updatePatient: normalPatientWrite,
  archivePatient: archivedPatientWrite,
  restorePatient: restoredPatientWrite,
  createAppointment: normalAppointmentWrite,
  updateAppointment: normalAppointmentWrite,
  archiveAppointment: archivedAppointmentWrite,
  restoreAppointment: archivedAppointmentWrite,
  checkInAppointment: checkInAppointmentWrite,
  createVisit: normalVisitWrite,
  updateVisit: normalVisitWrite,
  checkoutVisit: normalVisitWrite,
  archiveVisit: archivedVisitWrite,
  restoreVisit: archivedVisitWrite,
  addVitals: normalVitalsWrite,
  archiveVitals: archivedVitalsWrite,
  restoreVitals: archivedVitalsWrite,
  requestLabOrder: requestOrderWrite,
  requestImagingOrder: requestOrderWrite,
  requestMedicationOrder: requestOrderWrite,
  archiveLabOrder: archivedOrderWrite,
  archiveImagingOrder: archivedOrderWrite,
  archiveMedicationOrder: archivedOrderWrite,
  restoreLabOrder: archivedOrderWrite,
  restoreImagingOrder: archivedOrderWrite,
  restoreMedicationOrder: archivedOrderWrite,
} satisfies Record<string, Impact>;

export type WriteCommand = keyof typeof writeImpacts;

/** The paths and keys one command changes, given the ids its result names. */
export function writeImpact(
  command: WriteCommand,
  context: WriteContext = {},
): WriteImpact {
  return writeImpacts[command](context);
}
