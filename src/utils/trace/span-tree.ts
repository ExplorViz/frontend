import { Span } from 'explorviz-frontend/src/schemes/telemetry/traces';

/** A span with the spans it called, ordered by start time. */
export interface SpanTree {
  data: Span;
  children: SpanTree[];
  parent?: SpanTree;
}

/**
 * The spans as trees of calls. Spans without a parent, or whose parent is not among the spans,
 * are roots. Roots and the children of each span are ordered by start time.
 */
export function toSpanTree(spans: Span[]): SpanTree[] {
  const spanById = new Map<string, SpanTree>(spans.map((span) => [span.spanId, { data: span, children: [] }]));

  const roots: SpanTree[] = [];

  for (const span of spanById.values()) {
    const parent = span.data.parentSpanId ? spanById.get(span.data.parentSpanId) : undefined;

    if (parent) {
      span.parent = parent;
      parent.children.push(span);
    } else {
      roots.push(span);
    }
  }

  const byStart = (a: SpanTree, b: SpanTree) =>
    a.data.startUnixNano < b.data.startUnixNano ? -1 : a.data.startUnixNano > b.data.startUnixNano ? 1 : 0;

  const sortRecursively = (trees: SpanTree[]): void => {
    trees.sort(byStart);
    for (const tree of trees) {
      sortRecursively(tree.children);
    }
  };

  sortRecursively(roots);

  return roots;
}

/** The spans of the trees in the order of the tree view: each span followed by the spans it called. */
export function flattenSpanTrees(trees: SpanTree[]): Span[] {
  const result: Span[] = [];
  const visit = (tree: SpanTree) => {
    result.push(tree.data);
    tree.children.forEach(visit);
  };
  trees.forEach(visit);
  return result;
}
