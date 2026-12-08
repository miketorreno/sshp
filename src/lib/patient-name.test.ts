import { describe, expect, it } from "vitest";
import { formatPatientName } from "@/lib/patient-name";

describe("a patient's name", () => {
  it("joins the three parts in the order a clinician says them", () => {
    expect(
      formatPatientName({
        firstName: "Ada",
        middleName: "Quincy",
        lastName: "Lovelace",
      }),
    ).toBe("Ada Quincy Lovelace");
  });

  it("names a projection that carries only the parts it has", () => {
    // The archive lists the parts it knows; a name assembled from a narrower
    // projection still reads as a name rather than a string with a gap in it.
    expect(
      formatPatientName({ firstName: "Edsger", lastName: "Dijkstra" }),
    ).toBe("Edsger Dijkstra");
  });
});
