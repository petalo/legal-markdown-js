import type { Html } from 'mdast';

/** An `html` node whose value is Markdown that a plugin wrote, and not HTML of the document. */
export function markdownNode(value: string): Html {
  return { type: 'html', value, data: { markdown: true } } as Html;
}

/** Whether a node comes from {@link markdownNode}. */
export function isMarkdownNode(node: Html): boolean {
  return (node.data as { markdown?: boolean } | undefined)?.markdown === true;
}
