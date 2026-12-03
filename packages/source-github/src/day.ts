// The calendar day an instant falls on in the configured time zone, shared by the git and API halves.

/** A function giving the calendar day, as YYYY-MM-DD, that an instant falls on in a time zone. */
export function dayFormatter(timezone: string): (isoDate: string) => string | undefined {
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return (isoDate) => {
    const instant = new Date(isoDate);
    if (Number.isNaN(instant.getTime())) return undefined;
    const parts = format.formatToParts(instant);
    const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    return `${part("year")}-${part("month")}-${part("day")}`;
  };
}
