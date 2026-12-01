import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor } from "./cursor";

const position = {
  publishedAt: new Date("2026-11-30T12:34:56.789Z"),
  id: "01a22e07-d192-73fc-8ac2-c95045234b1b",
};

describe("feed cursor", () => {
  it("round-trips a position exactly", () => {
    expect(decodeCursor(encodeCursor(position))).toEqual(position);
  });

  it("is URL-safe", () => {
    expect(encodeCursor(position)).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it.each([
    ["empty", ""],
    ["not base64", "%%%"],
    [
      "missing id",
      Buffer.from("2026-11-30T12:34:56.789Z").toString("base64url"),
    ],
    ["bad date", Buffer.from(`yesterday|${position.id}`).toString("base64url")],
    [
      "bad id",
      Buffer.from("2026-11-30T12:34:56.789Z|1 OR 1=1").toString("base64url"),
    ],
    ["huge input", "a".repeat(10_000)],
  ])("rejects a tampered cursor (%s) by returning null", (_, value) => {
    expect(decodeCursor(value)).toBeNull();
  });
});
