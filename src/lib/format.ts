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
