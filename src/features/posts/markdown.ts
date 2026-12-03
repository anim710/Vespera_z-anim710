import type { Element, Nodes, Root as HastRoot } from "hast";
import type { Nodes as MdastNodes } from "mdast";
import rehypeSanitize from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { type Embed, toEmbed } from "./embeds";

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

// What follows our prefix in URLs we build: transformations and a public id.
// No dots, "%", "\\" or "@", so "..", encoded or not, can't climb to another cloud.
const OWN_IMAGE_PATH = /^[A-Za-z0-9_,:/-]+$/;

function isOwnImage(src: unknown, prefix: string | undefined): boolean {
  return (
    prefix !== undefined &&
    typeof src === "string" &&
    src.startsWith(prefix) &&
    OWN_IMAGE_PATH.test(src.slice(prefix.length))
  );
}

function keepOwnImages(node: Nodes, prefix: string | undefined): void {
  if (!("children" in node)) return;
  node.children = node.children.filter(
    (child) =>
      !(child.type === "element" && child.tagName === "img") ||
      isOwnImage(child.properties.src, prefix),
  );
  for (const child of node.children) {
    if (child.type === "element" && child.tagName === "img") {
      child.properties.loading = "lazy";
    }
    keepOwnImages(child, prefix);
  }
}

/** Outside images could track readers (pixels, IP logging): only ours are kept. */
function rehypeOwnImages(prefix: string | undefined) {
  return (tree: HastRoot) => keepOwnImages(tree, prefix);
}

/** A paragraph that is just a bare link (e.g. a pasted URL on its own line). */
function loneLinkHref(node: Nodes): string | undefined {
  if (node.type !== "element" || node.tagName !== "p") return undefined;
  const children = node.children.filter(
    (c) => !(c.type === "text" && !c.value.trim()),
  );
  const [link] = children;
  if (
    children.length !== 1 ||
    link.type !== "element" ||
    link.tagName !== "a"
  ) {
    return undefined;
  }
  const href = link.properties.href;
  const text = link.children
    .map((c) => (c.type === "text" ? c.value : ""))
    .join("");
  return typeof href === "string" && href === text ? href : undefined;
}

function embedElement(embed: Embed): Element {
  return {
    type: "element",
    tagName: "div",
    properties: { className: ["embed", `embed-${embed.kind}`] },
    children: [
      {
        type: "element",
        tagName: "iframe",
        properties: {
          src: embed.src,
          title: embed.title,
          loading: "lazy",
          allow: "encrypted-media; picture-in-picture; fullscreen",
          allowFullScreen: true,
          referrerPolicy: "strict-origin-when-cross-origin",
          sandbox: [
            "allow-scripts",
            "allow-same-origin",
            "allow-presentation",
            "allow-popups",
          ],
        },
        children: [],
      },
    ],
  };
}

function addEmbeds(node: Nodes): void {
  if (!("children" in node)) return;
  node.children = node.children.map((child) => {
    const href = loneLinkHref(child);
    const embed = href ? toEmbed(href) : null;
    return embed ? embedElement(embed) : child;
  });
  node.children.forEach(addEmbeds);
}

/** Runs after sanitizing, so the only iframes are the players built here. */
function rehypeEmbeds() {
  return (tree: HastRoot) => addEmbeds(tree);
}

// Raw HTML in Markdown is dropped by remark-rehype (no allowDangerousHtml);
// rehype-sanitize (GitHub's allow-list) is the second line of defence.
function buildProcessor(imageUrlPrefix: string | undefined) {
  return unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype)
    .use(rehypeSanitize)
    .use(rehypeEmbeds)
    .use(rehypeUgcLinks)
    .use(rehypeOwnImages, imageUrlPrefix)
    .use(rehypeStringify);
}

// Inline containers join their children directly; everything else is a block
// whose children are separated by spaces (so list items don't run together).
const INLINE_PARENTS = new Set([
  "paragraph",
  "heading",
  "emphasis",
  "strong",
  "delete",
  "link",
  "linkReference",
  "tableCell",
]);

/** Readable plain text: skips raw HTML and code blocks, keeps inline code. */
function plainText(node: MdastNodes): string {
  if (node.type === "html" || node.type === "code") return "";
  if (node.type === "text" || node.type === "inlineCode") return node.value;
  if (!("children" in node)) return "";
  const parts = node.children.map((child) => plainText(child));
  return INLINE_PARENTS.has(node.type) ? parts.join("") : parts.join(" ");
}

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
  { imageUrlPrefix }: { imageUrlPrefix?: string } = {},
): Promise<RenderedMarkdown> {
  const processor = buildProcessor(imageUrlPrefix);
  const tree = processor.parse(markdown);
  const text = plainText(tree).replace(/\s+/g, " ").trim();
  const words = text ? text.split(" ").length : 0;

  return {
    html: String(await processor.run(tree).then((h) => processor.stringify(h))),
    excerpt: toExcerpt(text),
    readingMinutes: words === 0 ? 0 : Math.ceil(words / WORDS_PER_MINUTE),
  };
}
