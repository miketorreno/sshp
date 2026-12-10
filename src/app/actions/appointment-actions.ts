"use server";
import { revalidateWrite } from "@/app/actions/revalidate-write";
import {
  actionFailure,
  FAILURE_CODES,
  parseSubmission,
  type ActionResult,
} from "@/lib/action-result";
import {
  checkInAppointment as checkInAppointmentCommand,
  createAppointment as createAppointmentCommand,
  archiveAppointment as archiveAppointmentCommand,
  restoreAppointment as restoreAppointmentCommand,
  updateAppointment as updateAppointmentCommand,
  type AppointmentArchiveResult,
  type AppointmentRestoreResult,
  type AppointmentWriteResult,
  type CheckInResult,
} from "@/server/appointments/commands";
import {
  createAppointmentInputFromFormData,
  createAppointmentSchema,
  updateAppointmentInputFromFormData,
  updateAppointmentSchema,
} from "@/server/appointments/schema";

/**
 * Form commands for appointments. They own the form contract: parse and validate
 * the submission, run the command, and revalidate the affected pages. The result
 * always comes back — success included — so the calling form can invalidate its
 * cached reads and then navigate. Only the auth actions redirect.
 */

export async function createAppointment(
  formData: FormData,
): Promise<ActionResult<AppointmentWriteResult>> {
  const submission = parseSubmission(
    createAppointmentSchema,
    createAppointmentInputFromFormData(formData),
  );

  if (!submission.ok) return submission;

  const result = await createAppointmentCommand(submission.input);

  if (!result.ok) return result;

  revalidateWrite("createAppointment", { appointmentId: result.data.id });

  return result;
}

export async function updateAppointment(
  formData: FormData,
): Promise<ActionResult<AppointmentWriteResult>> {
  const appointmentId = formData.get("id");

  if (typeof appointmentId !== "string" || !appointmentId) {
    return actionFailure(FAILURE_CODES.INVALID_INPUT, {
      fieldErrors: { id: ["Select an appointment to update"] },
    });
  }

  const submission = parseSubmission(
    updateAppointmentSchema,
    updateAppointmentInputFromFormData(formData),
  );

  if (!submission.ok) return submission;

  const result = await updateAppointmentCommand(
    appointmentId,
    submission.input,
  );

  if (!result.ok) return result;

  revalidateWrite("updateAppointment", { appointmentId: result.data.id });

  return result;
}

/**
 * Archiving is not a form submission, so it reports: the caller stays where it is
 * and invalidates the reads the archive changed.
 */
export async function archiveAppointment(
  appointmentId: string,
): Promise<ActionResult<AppointmentArchiveResult>> {
  const result = await archiveAppointmentCommand(appointmentId);

  if (!result.ok) return result;

  revalidateWrite("archiveAppointment", { appointmentId });

  return result;
}

/**
 * Reported rather than redirected, because the caller is the archive and stays in it.
 *
 * Only an administrator reaches this; an appointment whose patient is still archived
 * is refused by the command, and the archive screen already names the patient to
 * restore first.
 */
export async function restoreAppointment(
  appointmentId: string,
): Promise<ActionResult<AppointmentRestoreResult>> {
  const result = await restoreAppointmentCommand(appointmentId);

  if (!result.ok) return result;

  revalidateWrite("restoreAppointment", { appointmentId });

  return result;
}

/**
 * A check-in ends in the visit it opened, so it reports the visit and the caller
 * navigates to it. The click-in also changes the appointment, the calendar, Today's
 * Outpatients, and the new visit, and the write-impact map revalidates all four.
 */
export async function checkInAppointment(
  appointmentId: string,
): Promise<ActionResult<CheckInResult>> {
  const result = await checkInAppointmentCommand(appointmentId);

  if (!result.ok) return result;

  revalidateWrite("checkInAppointment", {
    appointmentId,
    visitId: result.data.visitId,
  });

  return result;
}
