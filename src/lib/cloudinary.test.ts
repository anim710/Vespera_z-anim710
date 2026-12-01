import { describe, expect, it } from "vitest";
import { imageUrl, isOwnUploadId, signParams } from "./cloudinary";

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

describe("upload ids and URLs", () => {
  const userId = "01a2b3c4-0000-7000-8000-000000000000";

  it("accepts only ids inside the user's own folder for that kind", () => {
    const own = `vespara/avatars/${userId}/abc123`;
    expect(isOwnUploadId("avatars", own, userId)).toBe(true);
    expect(isOwnUploadId("posts", own, userId)).toBe(false);
    expect(
      isOwnUploadId("posts", `vespara/posts/${userId}/abc_1-2`, userId),
    ).toBe(true);
    for (const bad of [
      `vespara/avatars/someone-else/abc123`,
      `vespara/avatars/${userId}/../x`,
      `vespara/avatars/${userId}/a/b`,
      `https://evil.example/x.png`,
    ]) {
      expect(isOwnUploadId("avatars", bad, userId)).toBe(false);
    }
  });

  it("builds resized, re-encoded delivery URLs on our cloud", () => {
    const id = `vespara/avatars/${userId}/abc123`;
    expect(imageUrl("demo", id, "avatar")).toBe(
      `https://res.cloudinary.com/demo/image/upload/c_fill,g_face,w_256,h_256,f_auto,q_auto/${id}`,
    );
    expect(imageUrl("demo", id, "cover")).toBe(
      `https://res.cloudinary.com/demo/image/upload/c_fill,g_auto,w_1200,h_630,f_auto,q_auto/${id}`,
    );
  });
});
