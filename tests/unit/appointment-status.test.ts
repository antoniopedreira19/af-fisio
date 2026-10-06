import { describe, expect, it } from "vitest";

import {
  appointmentStatuses,
  consumesPackageSession,
} from "../../src/modules/appointments/domain/appointment-status";

describe("package session consumption", () => {
  it("consumes one session only after an appointment is completed", () => {
    expect(consumesPackageSession("completed")).toBe(true);
  });

  it.each(appointmentStatuses.filter((status) => status !== "completed"))(
    "does not consume a session when status is %s",
    (status) => {
      expect(consumesPackageSession(status)).toBe(false);
    },
  );
});
