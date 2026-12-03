// The calendar day an instant falls on in the configured time zone, shared by the git and API halves, and its hour,
// for the git half.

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

/** A function giving the hour, 0 to 23, that an instant falls on in a time zone. */
export function hourFormatter(timezone: string): (isoDate: string) => number | undefined {
  const format = new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "2-digit", hourCycle: "h23" });
  return (isoDate) => {
    const instant = new Date(isoDate);
    if (Number.isNaN(instant.getTime())) return undefined;
    const hour = Number(format.formatToParts(instant).find((p) => p.type === "hour")?.value);
    return Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : undefined;
  };
}
