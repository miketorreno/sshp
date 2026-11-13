"use client";
import { useClinicTimeZone } from "@/components/clinic-time-zone-provider";
import { formatPatientName } from "@/lib/patient-name";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  calculateAge,
  formatClinicDate,
  formatClinicDateTime,
} from "@/lib/clinic-time";
import { usePatientDetail } from "@/client/patients/queries";
import { useVisitList } from "@/client/visits/queries";
import { usePermissions } from "@/components/permissions-provider";
import { PERMISSIONS } from "@/server/permissions";
import { MAX_LIST_LIMIT } from "@/server/visits/contract";
import type { VisitVitalsDto } from "@/server/visits/dto";
import {
  formatMeasurement,
  VITALS_MEASUREMENTS,
} from "@/server/visits/vitals-measurements";
import Image from "next/image";
import Link from "next/link";
import { use } from "react";

const PatientPage = ({ params }: { params: Promise<{ id: string }> }) => {
  // The clinic's zone, read from the server-rendered tree: a client component
  // cannot read `process.env`, so it is handed down. See ADR 0004.
  const zone = useClinicTimeZone();

  // Editing a patient is a registration write, so the control is offered only to
  // the roles the command behind it is for.
  const { can } = usePermissions();

  const { id } = use(params);

  const { isPending, isError, data: patient } = usePatientDetail(id);

  // A visit history is a read of visits, so a role that may read the patient may
  // not thereby read their history. The question is asked before the read fires,
  // rather than after it has been refused.
  const canReadVisits = can(PERMISSIONS.VISITS_READ);
  const history = useVisitList(
    { patientId: id, limit: MAX_LIST_LIMIT },
    { enabled: canReadVisits },
  );
  const visits = history.data ?? [];

  // The newest reading the patient has, across every visit in the history.
  const latestVitals = visits.reduce<VisitVitalsDto | null>(
    (latest, visit) => {
      const reading = visit.latestVitals;

      if (!reading) return latest;
      if (!latest) return reading;

      return reading.recordedAt > latest.recordedAt ? reading : latest;
    },
    null,
  );

  // Only the measurements the reading actually holds: a blank is a measurement
  // nobody took, not a zero, and the card for it would invent a reading.
  const measurements = latestVitals
    ? VITALS_MEASUREMENTS.filter(
        (measurement) => latestVitals[measurement.field] != null,
      )
    : [];

  if (isPending) {
    return (
      <div className="flex justify-center items-center h-40">
        <p>Loading patient...</p>
      </div>
    );
  }

  if (isError || !patient) {
    return (
      <div className="flex justify-center items-center h-40">
        <p className="text-red-600">Error loading patient</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold my-2">Patient Profile</h1>
      </div>

      <Card className="mb-8">
        <CardContent>
          <div className="space-y-12">
            <div className="grid md:grid-cols-3 gap-4">
              <div>
                <Image
                  src="https://placehold.co/100x100/png"
                  width={100}
                  height={100}
                  alt="profile"
                  className="rounded-full"
                />
                <h3 className="text-2xl font-semibold tracking-tight mt-8 mb-4">
                  {formatPatientName(patient)}
                </h3>
                {can(PERMISSIONS.PATIENTS_WRITE) && (
                  <Link href={`/patients/${patient.id}/edit`}>
                    <Button type="button" size={"sm"}>
                      Edit Patient
                    </Button>
                  </Link>
                )}
              </div>

              <div className="col-span-2">
                <div className="grid grid-cols-2 md:grid-cols-3">
                  <div className="my-3">
                    <p className="text-muted-foreground text-sm leading-6">
                      Gender
                    </p>
                    <p className="font-semibold text-sm leading-6">
                      {patient.gender}
                    </p>
                  </div>
                  <div className="my-3">
                    <p className="text-muted-foreground text-sm leading-6">
                      Age
                    </p>
                    <p className="font-semibold text-sm leading-6">
                      {calculateAge(patient.dateOfBirth, zone)}
                    </p>
                  </div>
                  <div className="my-3">
                    <p className="text-muted-foreground text-sm leading-6">
                      Blood
                    </p>
                    <p className="font-semibold text-sm leading-6">
                      {patient.bloodGroup}
                    </p>
                  </div>
                  {/* <div className="my-3">
                      <p className="text-muted-foreground text-sm leading-6">
                        Status
                      </p>
                      <p className="font-semibold text-sm leading-6">
                        {patient.patientStatus}
                      </p>
                    </div> */}
                  <div className="my-3">
                    <p className="text-muted-foreground text-sm leading-6">
                      Phone
                    </p>
                    <p className="font-semibold text-sm leading-6">
                      {patient.phone}
                    </p>
                  </div>
                  <div className="my-3">
                    <p className="text-muted-foreground text-sm leading-6">
                      Email
                    </p>
                    <p className="font-semibold text-sm leading-6">
                      {patient.email}
                    </p>
                  </div>
                  <div className="my-3">
                    <p className="text-muted-foreground text-sm leading-6">
                      Appointment
                    </p>
                    <p className="font-semibold text-sm leading-6"></p>
                  </div>
                  <div className="my-3">
                    <p className="text-muted-foreground text-sm leading-6">
                      Registered
                    </p>
                    <p className="font-semibold text-sm leading-6">
                      {formatClinicDate(patient.createdAt, zone)}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {latestVitals && measurements.length > 0 && (
        <section>
          <div className="flex flex-wrap items-baseline justify-between gap-2 my-2">
            <h2 className="text-xl font-semibold">Patient Current Vitals</h2>
            <p className="text-sm text-muted-foreground">
              Recorded {formatClinicDateTime(latestVitals.recordedAt, zone)}
              {latestVitals.recordedBy
                ? ` by ${latestVitals.recordedBy.name}`
                : ""}
            </p>
          </div>
          <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-8 mb-8">
            {measurements.map((measurement) => (
              <Card key={measurement.field}>
                <CardHeader>
                  <CardDescription>{measurement.label}</CardDescription>
                  <CardTitle className="text-xl font-semibold">
                    {formatMeasurement(latestVitals[measurement.field])}
                  </CardTitle>
                </CardHeader>
              </Card>
            ))}
          </div>
        </section>
      )}

      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold my-2">Patient History</h1>
        {canReadVisits && history.data && (
          <p>
            Showing {visits.length} {visits.length === 1 ? "visit" : "visits"}
          </p>
        )}
      </div>

      <Card>
        <CardContent>
          {!canReadVisits ? (
            <div className="flex justify-center items-center h-40">
              <p className="text-muted-foreground">
                Visit history is not available for your role.
              </p>
            </div>
          ) : history.isPending ? (
            <div className="flex justify-center items-center h-40">
              <p>Loading visits...</p>
            </div>
          ) : history.isError ? (
            <div className="flex justify-center items-center h-40">
              <p className="text-red-600">Could not load visit history.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date of Visit</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Examiner</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[50px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visits.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8">
                      No visits found
                    </TableCell>
                  </TableRow>
                ) : (
                  visits.map((visit) => (
                    <TableRow key={visit.id}>
                      <TableCell>
                        {formatClinicDateTime(visit.startDateTime, zone)}
                      </TableCell>
                      <TableCell>{visit.visitType}</TableCell>
                      <TableCell>{visit.provider?.name ?? "-"}</TableCell>
                      <TableCell>{visit.reason || "-"}</TableCell>
                      <TableCell>
                        {visit.endDateTime ? "Checked out" : "Open"}
                      </TableCell>
                      <TableCell>
                        <Link
                          href={`/visits/${visit.id}`}
                          className="underline"
                        >
                          View
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default PatientPage;
