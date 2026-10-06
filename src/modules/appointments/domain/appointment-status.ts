export const appointmentStatuses = [
  "scheduled",
  "confirmed",
  "in_progress",
  "completed",
  "cancelled",
  "no_show",
  "rescheduled",
] as const;

export type AppointmentStatus = (typeof appointmentStatuses)[number];

export function consumesPackageSession(status: AppointmentStatus): boolean {
  return status === "completed";
}
