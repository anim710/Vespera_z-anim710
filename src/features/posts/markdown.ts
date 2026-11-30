import type { Nodes, Root as HastRoot } from "hast";
import { toString } from "mdast-util-to-string";
import rehypeSanitize from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";

const WORDS_PER_MINUTE = 200;
const EXCERPT_MAX_CHARS = 200;

function addUgcRel(node: Nodes): void {
  if (node.type === "element" && node.tagName === "a") {
    node.properties.rel = ["nofollow", "ugc", "noopener"];
  }
  if ("children" in node) node.children.forEach(addUgcRel);
}

/** Readers' links are user content: give search engines no reason to follow them. */
function rehypeUgcLinks() {
  return (tree: HastRoot) => addUgcRel(tree);
}

// Raw HTML in Markdown is dropped by remark-rehype (no allowDangerousHtml);
// rehype-sanitize (GitHub's allow-list) is the second line of defence.
const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype)
  .use(rehypeSanitize)
  .use(rehypeUgcLinks)
  .use(rehypeStringify);

function toExcerpt(text: string): string {
  if (text.length <= EXCERPT_MAX_CHARS) return text;
  const cut = text.slice(0, EXCERPT_MAX_CHARS);
  const lastSpace = cut.lastIndexOf(" ");
  return `${lastSpace > 0 ? cut.slice(0, lastSpace) : cut}…`;
}

export type RenderedMarkdown = {
  html: string;
  excerpt: string;
  readingMinutes: number;
};

export async function renderMarkdown(
  markdown: string,
): Promise<RenderedMarkdown> {
  const tree = processor.parse(markdown);
  // Join blocks with spaces; toString(tree) would glue paragraphs together.
  const text = tree.children
    .map((block) => toString(block))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  const words = text ? text.split(" ").length : 0;

  return {
    html: String(await processor.run(tree).then((h) => processor.stringify(h))),
    excerpt: toExcerpt(text),
    readingMinutes: words === 0 ? 0 : Math.ceil(words / WORDS_PER_MINUTE),
  };
}
