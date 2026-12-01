import { describe, expect, it } from "vitest";
import { escapeLike } from "./like";

describe("escapeLike", () => {
  it("leaves ordinary text alone", () => {
    expect(escapeLike("ada park")).toBe("ada park");
  });

  it("escapes LIKE wildcards so they match literally", () => {
    expect(escapeLike("100%")).toBe("100\\%");
    expect(escapeLike("a_b")).toBe("a\\_b");
  });

  it("escapes the escape character itself first", () => {
    expect(escapeLike("C:\\path_%")).toBe("C:\\\\path\\_\\%");
  });
});
