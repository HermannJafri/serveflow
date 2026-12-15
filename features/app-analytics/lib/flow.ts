/**
 * The user-flow links as a chart can draw them.
 *
 * A Sankey diagram is a directed acyclic graph: it cannot draw a link that
 * leads back to a screen the flow already passed through, and the app's flow
 * is full of them (Home → Service → Home). So the chart keeps the heaviest
 * links that do not close a loop and drops the rest; every link, back-edges
 * included, stays in the table beside the chart.
 *
 * Self-contained so it is tested with `node --test`.
 */

export interface FlowLink {
  source: string;
  target: string;
  value: number;
  backCount: number;
}

export interface SankeyData {
  nodes: { name: string }[];
  links: { source: number; target: number; value: number }[];
  /** The links left out of the chart because they would close a loop. */
  dropped: FlowLink[];
}

export function buildSankey(links: readonly FlowLink[], maxLinks = 40): SankeyData {
  const usable = links
    .filter((link) => link.source !== link.target && Number.isFinite(link.value) && link.value > 0)
    .slice()
    .sort((a, b) => b.value - a.value || a.source.localeCompare(b.source) || a.target.localeCompare(b.target));

  const adjacency = new Map<string, Set<string>>();
  const reaches = (from: string, to: string): boolean => {
    const seen = new Set<string>([from]);
    const stack = [from];
    while (stack.length) {
      const node = stack.pop()!;
      if (node === to) return true;
      for (const next of adjacency.get(node) ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          stack.push(next);
        }
      }
    }
    return false;
  };

  const kept: FlowLink[] = [];
  const dropped: FlowLink[] = links.filter((link) => link.source === link.target);
  for (const link of usable) {
    // Adding source → target closes a loop if target can already reach source.
    if (kept.length >= maxLinks || reaches(link.target, link.source)) {
      dropped.push(link);
      continue;
    }
    kept.push(link);
    const out = adjacency.get(link.source) ?? new Set<string>();
    out.add(link.target);
    adjacency.set(link.source, out);
  }

  const names = [...new Set(kept.flatMap((link) => [link.source, link.target]))];
  const index = new Map(names.map((name, i) => [name, i]));
  return {
    nodes: names.map((name) => ({ name })),
    links: kept.map((link) => ({ source: index.get(link.source)!, target: index.get(link.target)!, value: link.value })),
    dropped,
  };
}
