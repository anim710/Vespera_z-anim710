import { describe, expect, it } from "vitest";
import { buildCommentTree, type CommentRow } from "./tree";

let clock = 0;
function row(id: string, parentId: string | null, deleted = false): CommentRow {
  clock += 1;
  return {
    id,
    parentId,
    body: deleted ? "" : `body ${id}`,
    deletedAt: deleted ? new Date(clock) : null,
    createdAt: new Date(clock),
    author: { username: `u_${id}`, name: `User ${id}` },
  };
}

const shape = (nodes: ReturnType<typeof buildCommentTree>): unknown =>
  nodes.map((n) => [n.id, n.deleted, shape(n.replies)]);

describe("buildCommentTree", () => {
  it("nests replies under their parents, oldest first", () => {
    const tree = buildCommentTree([
      row("a", null),
      row("b", null),
      row("a1", "a"),
      row("a1x", "a1"),
      row("a2", "a"),
    ]);
    expect(shape(tree)).toEqual([
      [
        "a",
        false,
        [
          ["a1", false, [["a1x", false, []]]],
          ["a2", false, []],
        ],
      ],
      ["b", false, []],
    ]);
  });

  it("keeps a deleted comment as a placeholder when it has live replies", () => {
    const tree = buildCommentTree([row("a", null, true), row("a1", "a")]);
    expect(shape(tree)).toEqual([["a", true, [["a1", false, []]]]]);
    expect(tree[0]).toMatchObject({ body: "", author: null });
  });

  it("drops deleted comments with no live replies, including deleted chains", () => {
    const tree = buildCommentTree([
      row("a", null, true),
      row("a1", "a", true),
      row("b", null),
    ]);
    expect(shape(tree)).toEqual([["b", false, []]]);
  });

  it("treats replies to a missing parent as top-level instead of losing them", () => {
    expect(shape(buildCommentTree([row("x", "gone")]))).toEqual([
      ["x", false, []],
    ]);
  });
});
