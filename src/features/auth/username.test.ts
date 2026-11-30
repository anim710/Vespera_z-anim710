import { describe, expect, it } from "vitest";
import { generateUsername } from "./username";

// Mirrors the users_username_format CHECK constraint.
const DB_FORMAT = /^[a-z0-9_]{3,32}$/;

describe("generateUsername", () => {
  it("builds a lowercase handle from the display name plus a random suffix", () => {
    expect(generateUsername("Ann Lee", "ann@example.com")).toMatch(
      /^ann_lee_[0-9a-f]{6}$/,
    );
  });

  it("falls back to the email local part when the name has no usable characters", () => {
    expect(generateUsername("李雷", "lei.li@example.com")).toMatch(
      /^lei_li_[0-9a-f]{6}$/,
    );
  });

  it("transliterates accented letters instead of splitting them", () => {
    expect(generateUsername("José Müller", "j@x.co")).toMatch(
      /^jose_muller_[0-9a-f]{6}$/,
    );
  });

  it("uses 'user' when neither name nor email gives a usable base", () => {
    expect(generateUsername("!!!", "...@example.com")).toMatch(
      /^user_[0-9a-f]{6}$/,
    );
  });

  it("always satisfies the database format, even for very long names", () => {
    for (const name of ["x".repeat(200), "A-B-C", "  spaced  out  ", "é"]) {
      expect(generateUsername(name, "a@b.co")).toMatch(DB_FORMAT);
    }
  });

  it("differs between calls for the same input", () => {
    expect(generateUsername("Ann", "a@b.co")).not.toBe(
      generateUsername("Ann", "a@b.co"),
    );
  });
});
