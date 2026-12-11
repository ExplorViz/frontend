import { ProgressBar, Spinner } from 'react-bootstrap';
import { ProgressState } from 'explorviz-frontend/src/hooks/useWatchAnalysisState';
import * as THREE from 'three';

export const RepoAnalysisProgress = ({
  state,
  onCancel,
  isCancelling = false,
}: {
  state: ProgressState | null;
  onCancel?: () => void;
  isCancelling?: boolean;
}) => {
  // A running analysis reports no commits until the repository is cloned and its commits are known.
  const isPreparing = state?.status === 'running' && state.totalCommits === 0;

  if (!state || state.status === 'pending' || isPreparing)
    return (
      <div className="repo-analysis-progress pending">
        <Spinner animation="border" role="status"></Spinner>
        {onCancel && (
          <button type="button" className="panel-action danger" onClick={onCancel} disabled={isCancelling}>
            {isCancelling ? 'Cancelling…' : 'Cancel analysis'}
          </button>
        )}
      </div>
    );

  if (state.status === 'cancelled') {
    return (
      <div className="repo-analysis-progress pending">
        <p className="panel-hint mb-0">Analysis cancelled.</p>
      </div>
    );
  }

  const totalFiles = Math.max(0, state.totalFiles);
  const analyzedFiles = THREE.MathUtils.clamp(state.analyzedFiles, 0, totalFiles);
  const percentage = totalFiles > 0 ? (analyzedFiles / totalFiles) * 100 : 0;
  const currentFile = state.currentAnalyzingFile ?? '';

  return (
    <section className="panel-group repo-analysis-progress" aria-labelledby="repo-analysis-progress-title">
      <header className="panel-group-header">
        <h6 className="panel-group-title" id="repo-analysis-progress-title">
          Analysis Progress
        </h6>
      </header>
      <div className="panel-group-body">
        <div className="panel-row stacked">
          <div className="panel-row-head">
            <span className="panel-label">Analyzed commits</span>
            <span className="repo-analysis-progress-count">
              {state.analyzedCommits}/{state.totalCommits}
            </span>
          </div>
          <ProgressBar now={percentage} label={`${percentage.toFixed(2)}%`} animated striped />
          <p className="repo-analysis-progress-file" title={currentFile || undefined}>
            {currentFile}
          </p>
        </div>
        {onCancel && (
          <div className="panel-row repo-analysis-progress-actions">
            <button type="button" className="panel-action danger" onClick={onCancel} disabled={isCancelling}>
              {isCancelling ? 'Cancelling…' : 'Cancel analysis'}
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
