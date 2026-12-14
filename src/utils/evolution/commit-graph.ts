import { CommitNode, CommitTree } from 'explorviz-frontend/src/schemes/evolution-data';

/** A commit placed in the graph: its row (newest first) and its lane (column). */
export type CommitGraphNode = {
  commit: CommitNode;
  branchName: string;
  row: number;
  lane: number;
  /** Branches whose newest commit this is. */
  branchTips: string[];
  /** Parents that are not part of the commit tree, e.g. as they were not analyzed. */
  hasMissingParents: boolean;
};

/**
 * A line from a commit down to one of its parents. Leaving the child, it bends into `lane`, runs
 * straight down in it and bends into the parent's lane at the parent's row. The lane is not used by
 * any other line in between.
 */
export type CommitGraphEdge = {
  fromRow: number;
  fromLane: number;
  toRow: number;
  toLane: number;
  lane: number;
  /** Branch of the parent the line leads to; it colors the line. */
  branchName: string;
  /** Whether the line leads to the child's first parent, or merges another parent in. */
  isFirstParent: boolean;
};

export type CommitGraph = {
  nodes: CommitGraphNode[];
  edges: CommitGraphEdge[];
  laneCount: number;
};

type GraphCommit = { commit: CommitNode; branchName: string };

function commitTime(commit: CommitNode): number {
  const time = commit.commitDate ? Date.parse(commit.commitDate) : NaN;
  return Number.isNaN(time) ? 0 : time;
}

/**
 * Orders commits newest first with every commit above its parents, as `git log --graph
 * --date-order` does: among the commits whose children are all placed, the newest comes next.
 */
function orderNewestFirst(commitsByHash: Map<string, GraphCommit>): GraphCommit[] {
  const childCount = new Map<string, number>();
  for (const hash of commitsByHash.keys()) {
    childCount.set(hash, 0);
  }
  for (const { commit } of commitsByHash.values()) {
    for (const parent of new Set(commit.parents ?? [])) {
      if (childCount.has(parent)) {
        childCount.set(parent, childCount.get(parent)! + 1);
      }
    }
  }

  const compare = (a: GraphCommit, b: GraphCommit) =>
    commitTime(b.commit) - commitTime(a.commit) || a.commit.hash.localeCompare(b.commit.hash);
  const ready = [...commitsByHash.values()].filter(({ commit }) => childCount.get(commit.hash) === 0);
  const ordered: GraphCommit[] = [];

  while (ready.length > 0) {
    // Repositories have few branches, so the ready list stays short
    ready.sort(compare);
    const next = ready.shift()!;
    ordered.push(next);
    for (const parent of new Set(next.commit.parents ?? [])) {
      const remaining = childCount.get(parent);
      if (remaining === undefined) {
        continue;
      }
      childCount.set(parent, remaining - 1);
      if (remaining === 1) {
        ready.push(commitsByHash.get(parent)!);
      }
    }
  }

  // Only parent cycles, which git cannot produce, leave commits unordered
  if (ordered.length < commitsByHash.size) {
    const orderedHashes = new Set(ordered.map(({ commit }) => commit.hash));
    ordered.push(...[...commitsByHash.values()].filter(({ commit }) => !orderedHashes.has(commit.hash)).sort(compare));
  }
  return ordered;
}

function takeFreeLane(lanes: (string | null)[]): number {
  const free = lanes.indexOf(null);
  if (free >= 0) {
    return free;
  }
  lanes.push(null);
  return lanes.length - 1;
}

/**
 * Lays out the commits of all branches of a commit tree as a graph like the one of GitLab's
 * repository graph: one commit per row, newest first, each line of development in its own lane.
 */
export function layoutCommitGraph(tree: CommitTree | undefined): CommitGraph {
  const commitsByHash = new Map<string, GraphCommit>();
  const branchTipsByHash = new Map<string, string[]>();
  for (const branch of tree?.branches ?? []) {
    for (const commit of branch.commits) {
      if (!commitsByHash.has(commit.hash)) {
        commitsByHash.set(commit.hash, { commit, branchName: branch.name });
      }
    }
    const tip = branch.commits.at(-1);
    if (tip) {
      branchTipsByHash.set(tip.hash, [...(branchTipsByHash.get(tip.hash) ?? []), branch.name]);
    }
  }

  const ordered = orderNewestFirst(commitsByHash);
  const rowByHash = new Map(ordered.map(({ commit }, row) => [commit.hash, row]));

  // The hash each lane waits for; null for a free lane. Lanes keep their position, so that lines
  // never move sideways while they pass other commits.
  const lanes: (string | null)[] = [];
  // Per lane, whether the line in it continues the first-parent chain of a commit of that branch
  const laneContinuesBranch: (string | null)[] = [];
  const pendingEdges: Array<Omit<CommitGraphEdge, 'toLane'> & { toHash: string }> = [];
  const nodes: CommitGraphNode[] = [];
  let laneCount = 0;

  ordered.forEach(({ commit, branchName }, row) => {
    const waitingLanes = lanes.flatMap((hash, lane) => (hash === commit.hash ? [lane] : []));
    // Of several lines that end here, the one continuing the commit's own branch keeps its lane
    const lane =
      waitingLanes.find((waitingLane) => laneContinuesBranch[waitingLane] === branchName) ??
      waitingLanes[0] ??
      takeFreeLane(lanes);
    // All lines that wait for this commit end here
    for (const waitingLane of waitingLanes) {
      lanes[waitingLane] = null;
    }

    const parents = [...new Set(commit.parents ?? [])];
    let hasMissingParents = false;
    parents.forEach((parent, index) => {
      if (!rowByHash.has(parent)) {
        hasMissingParents = true;
        return;
      }
      const isFirstParent = index === 0;
      let edgeLane: number;
      if (isFirstParent && lanes[lane] === null) {
        edgeLane = lane;
      } else {
        // A merged parent that is awaited already joins the line that waits for it
        const awaitedLane = isFirstParent ? -1 : lanes.indexOf(parent);
        edgeLane = awaitedLane >= 0 ? awaitedLane : takeFreeLane(lanes);
      }
      if (lanes[edgeLane] !== parent) {
        laneContinuesBranch[edgeLane] = isFirstParent ? branchName : null;
      }
      lanes[edgeLane] = parent;
      pendingEdges.push({
        fromRow: row,
        fromLane: lane,
        toRow: rowByHash.get(parent)!,
        toHash: parent,
        lane: edgeLane,
        branchName: commitsByHash.get(parent)!.branchName,
        isFirstParent,
      });
    });

    laneCount = Math.max(laneCount, lanes.length);
    nodes.push({
      commit,
      branchName,
      row,
      lane,
      branchTips: branchTipsByHash.get(commit.hash) ?? [],
      hasMissingParents,
    });
  });

  const edges = pendingEdges.map(({ toHash, ...edge }) => ({ ...edge, toLane: nodes[rowByHash.get(toHash)!].lane }));
  return { nodes, edges, laneCount: Math.max(laneCount, 1) };
}
