/**
 * A patient's name, assembled in one place.
 *
 * Every screen that names a patient reads the same way — first, middle, last — so
 * the order and the spacing are decided here rather than repeated per view. A
 * projection that carries only some of the parts still formats the parts it has.
 */
export function formatPatientName(patient: {
  firstName: string;
  middleName?: string | null;
  lastName: string;
}): string {
  return [patient.firstName, patient.middleName, patient.lastName]
    .filter((part): part is string => Boolean(part))
    .join(" ");
}
