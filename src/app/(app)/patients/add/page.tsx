"use client";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { invalidateWrite } from "@/client/write-invalidation";
import { patientPage } from "@/server/patients/contract";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createPatient } from "@/app/actions/patient-actions";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const AddPatientPage = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [result, submit, isSubmitting] = useActionState(
    async (
      _previous: Awaited<ReturnType<typeof createPatient>> | null,
      formData: FormData
    ) => {
      const outcome = await createPatient(formData);

      if (outcome.ok) {
        await invalidateWrite(queryClient, "createPatient", {
          patientId: outcome.data.id,
        });
        router.push(patientPage(outcome.data.id));
      }

      return outcome;
    },
    null
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold my-2">Add Patient</h1>
      </div>

      <Card>
        <CardContent>
          <form action={submit} className="space-y-12">
            <div className="grid md:grid-cols-3 gap-8">
              <div className="grid gap-3">
                <Label htmlFor="firstName">
                  First Name<span className="text-red-500">*</span>
                </Label>
                <Input
                  id="firstName"
                  name="firstName"
                  placeholder=""
                  type="text"
                  required
                />
              </div>

              <div className="grid gap-3">
                <Label htmlFor="middleName">
                  Middle Name<span className="text-red-500">*</span>
                </Label>
                <Input
                  id="middleName"
                  name="middleName"
                  placeholder=""
                  type="text"
                  required
                />
              </div>

              <div className="grid gap-3">
                <Label htmlFor="lastName">
                  Last Name<span className="text-red-500">*</span>
                </Label>
                <Input
                  id="lastName"
                  name="lastName"
                  placeholder=""
                  type="text"
                  required
                />
              </div>
            </div>

            <div className="grid md:grid-cols-3 gap-8">
              <div className="grid gap-3">
                <Label htmlFor="dateOfBirth">
                  Date of Birth<span className="text-red-500">*</span>
                </Label>
                <Input
                  id="dateOfBirth"
                  name="dateOfBirth"
                  type="date"
                  required
                />
              </div>

              <div className="grid gap-3">
                <Label htmlFor="gender">
                  Gender<span className="text-red-500">*</span>
                </Label>
                <Select name="gender" required>
                  <SelectTrigger>
                    <SelectValue placeholder="" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Male">Male</SelectItem>
                    <SelectItem value="Female">Female</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-3">
                <Label htmlFor="bloodGroup">
                  Blood Type<span className="text-red-500">*</span>
                </Label>
                <Select name="bloodGroup" required>
                  <SelectTrigger>
                    <SelectValue placeholder="" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="A+">A+</SelectItem>
                    <SelectItem value="A-">A-</SelectItem>
                    <SelectItem value="B+">B+</SelectItem>
                    <SelectItem value="B-">B-</SelectItem>
                    <SelectItem value="AB+">AB+</SelectItem>
                    <SelectItem value="AB-">AB-</SelectItem>
                    <SelectItem value="O+">O+</SelectItem>
                    <SelectItem value="O-">O-</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-10">
              <div className="grid gap-3">
                <Label htmlFor="placeOfBirth">Place of Birth</Label>
                <Textarea
                  id="placeOfBirth"
                  name="placeOfBirth"
                  placeholder=""
                />
              </div>

              <div className="grid gap-3">
                <Label htmlFor="occupation">Occupation</Label>
                <Textarea id="occupation" name="occupation" placeholder="" />
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-10">
              <div className="grid gap-3">
                <Label htmlFor="phone">Phone</Label>
                <Input id="phone" name="phone" type="tel" placeholder="" />
              </div>

              <div className="grid gap-3">
                <Label htmlFor="email">
                  Email<span className="text-red-500">*</span>
                </Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder=""
                  required
                />
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-10">
              <div className="grid gap-3">
                <Label htmlFor="address">Address</Label>
                <Textarea id="address" name="address" placeholder="" />
              </div>

              <div className="grid gap-3">
                <Label htmlFor="country">Country</Label>
                <Textarea id="country" name="country" placeholder="" />
              </div>
            </div>

            <hr />

            <div className="grid md:grid-cols-2 gap-10">
              <div className="grid gap-3">
                <Label htmlFor="guardian">Guardian</Label>
                <Input
                  id="guardian"
                  name="guardian"
                  type="text"
                  placeholder=""
                />
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-10">
              <div className="grid gap-3">
                <Label htmlFor="referredBy">Referred By</Label>
                <Input
                  id="referredBy"
                  name="referredBy"
                  type="text"
                  placeholder=""
                />
              </div>

              <div className="grid gap-3">
                <Label htmlFor="referredDate">Referred Date</Label>
                <Input
                  id="referredDate"
                  name="referredDate"
                  type="date"
                  placeholder=""
                />
              </div>
            </div>

            {result && !result.ok && (
              <p className="text-red-600">{result.error.message}</p>
            )}

            <Button type="submit" className="mt-4" disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : "Add Patient"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default AddPatientPage;
