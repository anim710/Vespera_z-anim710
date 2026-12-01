export type CommentRow = {
  id: string;
  parentId: string | null;
  body: string;
  deletedAt: Date | null;
  createdAt: Date;
  author: { username: string; name: string };
};

export type CommentNode = {
  id: string;
  body: string;
  deleted: boolean;
  createdAt: Date;
  // Null for deleted comments: who wrote a removed comment isn't shown.
  author: CommentRow["author"] | null;
  replies: CommentNode[];
};

/** Rows must be oldest first; replies keep that order under each parent. */
export function buildCommentTree(rows: CommentRow[]): CommentNode[] {
  const nodes = new Map<string, CommentNode>();
  for (const row of rows) {
    const deleted = row.deletedAt !== null;
    nodes.set(row.id, {
      id: row.id,
      body: deleted ? "" : row.body,
      deleted,
      createdAt: row.createdAt,
      author: deleted ? null : row.author,
      replies: [],
    });
  }

  const roots: CommentNode[] = [];
  for (const row of rows) {
    const node = nodes.get(row.id)!;
    const parent = row.parentId ? nodes.get(row.parentId) : undefined;
    (parent ? parent.replies : roots).push(node);
  }

  // A deleted comment stays only as a placeholder for live replies under it.
  const prune = (list: CommentNode[]): CommentNode[] =>
    list
      .map((node) => ({ ...node, replies: prune(node.replies) }))
      .filter((node) => !node.deleted || node.replies.length > 0);
  return prune(roots);
}
