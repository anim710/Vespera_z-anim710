const formats = {
  medium: new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeZone: "UTC",
  }),
  long: new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }),
};

/** UTC so server and client render the same date (no hydration mismatch). */
export function formatDate(date: Date, style: keyof typeof formats = "medium") {
  return formats[style].format(date);
}

const dateTimeFormat = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

/** Date and time in UTC, labelled so readers know which clock it is. */
export function formatDateTime(date: Date) {
  return `${dateTimeFormat.format(date)} UTC`;
}
