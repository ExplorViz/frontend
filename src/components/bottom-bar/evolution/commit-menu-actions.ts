import type { StarPointMenuAction } from 'explorviz-frontend/src/components/bottom-bar/starred/star-point-menu';
import { Commit } from 'explorviz-frontend/src/schemes/evolution-data';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import {
  buildRemoteCommitUrl,
  buildRemoteCompareUrl,
} from 'explorviz-frontend/src/utils/landscape/repository-file-url';

const SHORT_HASH_LENGTH = 8;

export const shortCommitHash = (hash: string) => hash.slice(0, SHORT_HASH_LENGTH);

type CommitMenuActionsInput = {
  commitHash: string;
  branchName: string;
  /** Tags of the commit, each of which gets its own copy entry. */
  tags?: string[];
  remoteUrl: string | undefined;
  /** The commits currently selected in the commit's repository. */
  selectedCommitsForRepo: Commit[];
  /** Whether the other commit is older than the one the menu is open for. */
  isOlderThanCommit(otherCommitHash: string): boolean;
  /** Selects the commit like a click, or like a Cmd/Ctrl+click with addToSelection. */
  selectCommit(addToSelection: boolean): void;
};

function openInNewTab(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

function copyToClipboard(text: string, what: string) {
  const toasts = useToastHandlerStore.getState();
  void navigator.clipboard
    .writeText(text)
    .then(() => toasts.showSuccessToastMessage(`${text} copied to clipboard`))
    .catch(() => toasts.showErrorToastMessage(`Could not copy the ${what}`));
}

/**
 * The entries of the context menu of a commit, the same in the commit chart and the commit tree,
 * shown above the star entries.
 */
export function buildCommitMenuActions({
  commitHash,
  branchName,
  tags = [],
  remoteUrl,
  selectedCommitsForRepo,
  isOlderThanCommit,
  selectCommit,
}: CommitMenuActionsInput): StarPointMenuAction[] {
  const otherSelected = selectedCommitsForRepo.find((commit) => commit.commitId !== commitHash);
  const isSelected = selectedCommitsForRepo.some((commit) => commit.commitId === commitHash);

  const actions: StarPointMenuAction[] = [
    {
      id: 'show',
      label: 'Show Commit',
      tooltip: 'Show only this commit in the visualization',
      onSelect: () => selectCommit(false),
    },
  ];
  if (otherSelected && !isSelected) {
    actions.push({
      id: 'compare',
      label: `Compare with ${shortCommitHash(otherSelected.commitId)}`,
      tooltip: 'Show this commit and the selected one in the visualization',
      onSelect: () => selectCommit(true),
    });
  }

  const remoteCommitUrl = buildRemoteCommitUrl(remoteUrl, commitHash);
  actions.push({
    id: 'open-remote',
    label: 'Open Remote Commit',
    disabled: !remoteCommitUrl,
    tooltip: remoteCommitUrl
      ? 'Open the commit on its Git host in a new tab'
      : 'The repository has no remote on GitHub, GitLab or Bitbucket',
    onSelect: () => remoteCommitUrl && openInNewTab(remoteCommitUrl),
  });
  if (otherSelected) {
    const remoteCompareUrl = isOlderThanCommit(otherSelected.commitId)
      ? buildRemoteCompareUrl(remoteUrl, otherSelected.commitId, commitHash)
      : buildRemoteCompareUrl(remoteUrl, commitHash, otherSelected.commitId);
    if (remoteCompareUrl) {
      actions.push({
        id: 'compare-remote',
        label: `Open Remote Comparison with ${shortCommitHash(otherSelected.commitId)}`,
        tooltip: 'Open the changes between both commits on the Git host in a new tab',
        onSelect: () => openInNewTab(remoteCompareUrl),
      });
    }
  }

  actions.push(
    {
      id: 'copy-hash',
      label: 'Copy Commit Hash',
      onSelect: () => copyToClipboard(commitHash, 'commit hash'),
    },
    {
      id: 'copy-branch',
      label: 'Copy Branch Name',
      tooltip: branchName,
      disabled: !branchName,
      onSelect: () => copyToClipboard(branchName, 'branch name'),
    },
    ...tags.map((tag) => ({
      id: `copy-tag-${tag}`,
      label: tags.length === 1 ? 'Copy Tag' : `Copy Tag ${tag}`,
      tooltip: tag,
      onSelect: () => copyToClipboard(tag, 'tag'),
    }))
  );
  return actions;
}
