"use server";
import { revalidateWrite } from "@/app/actions/revalidate-write";
import {
  actionFailure,
  FAILURE_CODES,
  parseSubmission,
  type ActionResult,
} from "@/lib/action-result";
import {
  createPatient as createPatientCommand,
  archivePatient as archivePatientCommand,
  restorePatient as restorePatientCommand,
  updatePatient as updatePatientCommand,
  type PatientArchiveResult,
  type PatientRestoreResult,
  type PatientWriteResult,
} from "@/server/patients/commands";
import {
  patientInputFromFormData,
  patientInputSchema,
} from "@/server/patients/schema";

/**
 * Form commands for patients. They own the form contract: parse and validate
 * the submission, run the command, and revalidate the affected pages. The result
 * always comes back — success included — so the calling form can invalidate its
 * cached reads and then navigate. Only the auth actions redirect.
 */

export async function createPatient(
  formData: FormData,
): Promise<ActionResult<PatientWriteResult>> {
  const submission = parsePatientForm(formData);

  if (!submission.ok) return submission;

  const result = await createPatientCommand(submission.input);

  if (!result.ok) return result;

  revalidateWrite("createPatient", { patientId: result.data.id });

  return result;
}

export async function updatePatient(
  formData: FormData,
): Promise<ActionResult<PatientWriteResult>> {
  const patientId = formData.get("id");

  if (typeof patientId !== "string" || !patientId) {
    return actionFailure(FAILURE_CODES.INVALID_INPUT, {
      fieldErrors: { id: ["Select a patient to update"] },
    });
  }

  const submission = parsePatientForm(formData);

  if (!submission.ok) return submission;

  const result = await updatePatientCommand(patientId, submission.input);

  if (!result.ok) return result;

  revalidateWrite("updatePatient", { patientId: result.data.id });

  return result;
}

/**
 * Archiving is not a form submission, so it reports: the caller stays where it is
 * and invalidates the reads the archive changed.
 */
export async function archivePatient(
  patientId: string,
): Promise<ActionResult<PatientArchiveResult>> {
  const result = await archivePatientCommand(patientId);

  if (!result.ok) return result;

  revalidateWrite("archivePatient", { patientId });

  return result;
}

/**
 * Reported rather than redirected: a patient is restored from the archive and from a
 * row on the patient list, and both callers stay where they are and drop the row from
 * their own reads.
 *
 * Only an administrator reaches this, and the refusal comes from the command, so a
 * clinician who finds the button sees the same answer the boundary gives.
 */
export async function restorePatient(
  patientId: string,
): Promise<ActionResult<PatientRestoreResult>> {
  const result = await restorePatientCommand(patientId);

  if (!result.ok) return result;

  revalidateWrite("restorePatient", { patientId });

  return result;
}

/** Parses a patient submission, or returns the failure the form should show. */
function parsePatientForm(formData: FormData) {
  return parseSubmission(
    patientInputSchema,
    patientInputFromFormData(formData),
  );
}
