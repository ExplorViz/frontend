import { Commit, CommitXAxisPlacement, RepoNameCommitTreeMap } from 'explorviz-frontend/src/schemes/evolution-data';
import { addCommitToSelection, selectOnlyCommit } from 'explorviz-frontend/src/utils/evolution/commits';

type ModifierKeys = Pick<MouseEvent, 'ctrlKey' | 'metaKey' | 'shiftKey'>;

export function isMacPlatform(): boolean {
  return typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);
}

/** The key that adds a commit to the selection: Cmd on macOS, where Ctrl+click is a right-click. */
export const ADD_TO_SELECTION_KEY_LABEL = isMacPlatform() ? 'Cmd' : 'Ctrl';

/** Whether a click adds the commit to the selection for comparison instead of selecting it alone. */
export function isAddToSelectionClick(event: ModifierKeys | undefined | null, isMac = isMacPlatform()): boolean {
  if (!event) {
    return false;
  }
  return event.shiftKey || (isMac ? event.metaKey : event.ctrlKey);
}

/**
 * Per repository, the commit last selected with a plain click. It stays selected while commits to
 * compare it with are picked with a modified click. Shared by the commit chart and the commit tree.
 */
const anchorCommitIdByRepoName = new Map<string, string>();

/**
 * The selection after clicking a commit, the same in the commit chart and the commit tree: a click
 * selects only that commit. A click with Cmd/Ctrl or Shift selects a second commit to compare it
 * with, which replaces a second commit selected before; the first commit stays. Such a click on the
 * second commit deselects it again, and on the first commit changes nothing.
 */
export function selectionAfterCommitClick(
  selectedCommits: Map<string, Commit[]>,
  repoName: string,
  commit: Commit,
  addToSelection: boolean,
  repoNameCommitTreeMap: RepoNameCommitTreeMap,
  xAxisPlacement: CommitXAxisPlacement
): Map<string, Commit[]> {
  const selectedForRepo = selectedCommits.get(repoName) ?? [];
  // The selection may also have been changed elsewhere, which then decides about the first commit
  const anchor =
    selectedForRepo.find((selected) => selected.commitId === anchorCommitIdByRepoName.get(repoName)) ??
    selectedForRepo[0];

  if (!addToSelection || !anchor) {
    anchorCommitIdByRepoName.set(repoName, commit.commitId);
    return selectOnlyCommit(selectedCommits, repoName, commit);
  }

  anchorCommitIdByRepoName.set(repoName, anchor.commitId);
  if (commit.commitId === anchor.commitId) {
    return selectedCommits;
  }

  const onlyAnchor = selectOnlyCommit(selectedCommits, repoName, anchor);
  const isSelectedSecondCommit = selectedForRepo.some((selected) => selected.commitId === commit.commitId);
  return isSelectedSecondCommit
    ? onlyAnchor
    : addCommitToSelection(onlyAnchor, repoName, commit, repoNameCommitTreeMap, xAxisPlacement);
}
