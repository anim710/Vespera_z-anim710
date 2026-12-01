import { describe, expect, it } from "vitest";
import { avatarUrl, isOwnAvatarId, signParams } from "./cloudinary";

describe("signParams", () => {
  it("matches the worked example in Cloudinary's upload signature docs", () => {
    expect(
      signParams(
        {
          eager: "w_400,h_300,c_pad|w_260,h_200,c_crop",
          public_id: "sample_image",
          timestamp: 1315060510,
        },
        "abcd",
      ),
    ).toBe("bfd09f95f331f558cbd1320e67aa8d488770583e");
  });

  it("sorts parameters, so the order they are given in doesn't matter", () => {
    expect(signParams({ b: "2", a: "1" }, "s")).toBe(
      signParams({ a: "1", b: "2" }, "s"),
    );
  });
});

describe("avatar ids and URLs", () => {
  const userId = "01a2b3c4-0000-7000-8000-000000000000";

  it("accepts only ids inside the user's own avatar folder", () => {
    expect(isOwnAvatarId(`vespara/avatars/${userId}/abc123`, userId)).toBe(
      true,
    );
    expect(isOwnAvatarId(`vespara/avatars/someone-else/abc123`, userId)).toBe(
      false,
    );
    expect(isOwnAvatarId(`vespara/avatars/${userId}/../x`, userId)).toBe(false);
    expect(isOwnAvatarId(`https://evil.example/x.png`, userId)).toBe(false);
  });

  it("builds a resized, re-encoded delivery URL on our cloud", () => {
    expect(avatarUrl("demo", `vespara/avatars/${userId}/abc123`)).toBe(
      `https://res.cloudinary.com/demo/image/upload/c_fill,g_face,w_256,h_256,f_auto,q_auto/vespara/avatars/${userId}/abc123`,
    );
  });
});
