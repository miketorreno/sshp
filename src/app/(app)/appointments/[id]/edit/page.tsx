"use client";
import { useClinicTimeZone } from "@/components/clinic-time-zone-provider";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { fieldErrorReader } from "@/lib/action-result";
import { toDateTimeLocalValue } from "@/lib/clinic-time";
import { formatPatientName } from "@/lib/patient-name";
import { useRouter } from "next/navigation";
import { use, useActionState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { updateAppointment } from "@/app/actions/appointment-actions";
import { useAppointmentDetail } from "@/client/appointments/queries";
import { invalidateWrite } from "@/client/write-invalidation";
import { appointmentPage } from "@/server/appointments/contract";
import { useQueryClient } from "@tanstack/react-query";
import { useSyncedDraft } from "@/hooks/use-synced-draft";

type AppointmentActionState = Awaited<
  ReturnType<typeof updateAppointment>
> | null;

const EditAppointmentPage = ({
  params,
}: {
  params: Promise<{ id: string }>;
}) => {
  // The clinic's zone, read from the server-rendered tree: a client component
  // cannot read `process.env`, so it is handed down. See ADR 0004.
  const zone = useClinicTimeZone();

  const router = useRouter();
  const queryClient = useQueryClient();
  const { id } = use(params);
  const { isPending, isError, data: appointment } = useAppointmentDetail(id);
  // A background refetch of the appointment does not disturb an edit in progress;
  // a committed change to it replaces the draft. See `useSyncedDraft`.
  const { draft, update } = useSyncedDraft(appointment);
  const [result, submit, isSubmitting] = useActionState(
    async (_previous: AppointmentActionState, formData: FormData) => {
      const outcome = await updateAppointment(formData);

      if (outcome.ok) {
        await invalidateWrite(queryClient, "updateAppointment", {
          appointmentId: outcome.data.id,
        });
        router.push(appointmentPage(outcome.data.id));
      }

      return outcome;
    },
    null,
  );

  if (isPending) {
    return (
      <div className="flex justify-center items-center h-40">
        <p>Loading appointment...</p>
      </div>
    );
  }

  if (isError || !appointment || !draft) {
    return (
      <div className="flex justify-center items-center h-40">
        <p className="text-red-600">Appointment not found</p>
      </div>
    );
  }

  const fieldError = fieldErrorReader(result);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold my-2">Edit Appointment</h1>
      </div>

      <Card className="mb-8">
        <CardContent>
          <form action={submit} className="space-y-12">
            <input type="hidden" name="id" value={appointment.id} />

            <div className="grid md:grid-cols-2 gap-8">
              <div className="grid gap-3">
                <Label htmlFor="patient">Patient</Label>
                <Input
                  id="patient"
                  value={formatPatientName(appointment.patient)}
                  disabled
                />
              </div>

              <div className="grid gap-3">
                <Label htmlFor="provider">Provider</Label>
                <Input
                  id="provider"
                  // A provider who exists is the provider, whatever their role;
                  // "Unassigned" is the truth only when there is nobody assigned.
                  value={appointment.provider?.name ?? "Unassigned"}
                  disabled
                />
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-8">
              <div className="grid gap-3">
                <Label htmlFor="startDateTime">
                  Start Date<span className="text-red-500">*</span>
                </Label>
                <Input
                  id="startDateTime"
                  name="startDateTime"
                  type="datetime-local"
                  required
                  value={toDateTimeLocalValue(draft.startDateTime, zone)}
                  onChange={(event) =>
                    update("startDateTime", event.target.value)
                  }
                />
              </div>

              <div className="grid gap-3">
                <Label htmlFor="endDateTime">
                  End Date<span className="text-red-500">*</span>
                </Label>
                <Input
                  id="endDateTime"
                  name="endDateTime"
                  type="datetime-local"
                  required
                  value={toDateTimeLocalValue(draft.endDateTime, zone)}
                  onChange={(event) =>
                    update("endDateTime", event.target.value)
                  }
                />
                {fieldError("endDateTime") && (
                  <p className="text-sm text-red-600">
                    {fieldError("endDateTime")}
                  </p>
                )}
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-8">
              <div className="grid gap-3">
                <Label htmlFor="appointmentType">
                  Type<span className="text-red-500">*</span>
                </Label>
                <Select
                  name="appointmentType"
                  required
                  value={draft.appointmentType}
                  onValueChange={(value) =>
                    update(
                      "appointmentType",
                      value as typeof draft.appointmentType,
                    )
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ADMISSION">Admission</SelectItem>
                    <SelectItem value="CLINIC">Clinic</SelectItem>
                    <SelectItem value="EMERGENCY">Emergency</SelectItem>
                    <SelectItem value="FOLLOWUP">Follow-up</SelectItem>
                    <SelectItem value="IMAGING">Imaging</SelectItem>
                    <SelectItem value="LAB">Lab</SelectItem>
                    <SelectItem value="PHARMACY">Pharmacy</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-3">
                <Label htmlFor="appointmentStatus">Status</Label>
                <Select
                  name="appointmentStatus"
                  value={draft.appointmentStatus}
                  onValueChange={(value) =>
                    update(
                      "appointmentStatus",
                      value as typeof draft.appointmentStatus,
                    )
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ATTENDED">Attended</SelectItem>
                    <SelectItem value="CANCELLED">Cancelled</SelectItem>
                    <SelectItem value="MISSED">Missed</SelectItem>
                    <SelectItem value="SCHEDULED">Scheduled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-10">
              <div className="grid gap-3">
                <Label htmlFor="reason">Reason</Label>
                <Textarea
                  id="reason"
                  name="reason"
                  value={draft.reason ?? ""}
                  onChange={(event) =>
                    update(
                      "reason",
                      event.target.value === "" ? null : event.target.value,
                    )
                  }
                />
              </div>
            </div>

            {result && !result.ok && (
              <p className="text-red-600">{result.error.message}</p>
            )}

            <Button type="submit" className="mt-4 mr-2" disabled={isSubmitting}>
              {isSubmitting ? "Updating..." : "Update Appointment"}
            </Button>
            <Button type="button" onClick={() => router.back()}>
              Back
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default EditAppointmentPage;
