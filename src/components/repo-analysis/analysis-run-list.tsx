import { AnalysisRun, describeAnalysisConfiguration } from 'explorviz-frontend/src/utils/code-analysis/analysis-runs';
import { fetchAnalysisRuns, fetchRepositories } from 'explorviz-frontend/src/utils/evolution/evolution-requests';
import { useEffect, useState } from 'react';

type Props = {
  /** Changing it reloads the repositories and runs, e.g. after an analysis finished. */
  refreshKey?: number;
};

type Loaded<T> = { status: 'loading' } | { status: 'error'; message: string } | { status: 'loaded'; data: T };

const startTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** Lists the analysis runs of a repository of the selected landscape with the configuration of each run. */
export const AnalysisRunList = ({ refreshKey = 0 }: Props) => {
  const [repositories, setRepositories] = useState<Loaded<string[]>>({ status: 'loading' });
  const [selectedRepository, setSelectedRepository] = useState('');
  const [runs, setRuns] = useState<Loaded<AnalysisRun[]> | null>(null);

  useEffect(() => {
    let cancelled = false;
    setRepositories({ status: 'loading' });
    fetchRepositories()
      .then((names) => {
        if (cancelled) return;
        setRepositories({ status: 'loaded', data: names });
        setSelectedRepository((current) => (names.includes(current) ? current : (names[0] ?? '')));
      })
      .catch((error: Error) => {
        if (!cancelled) setRepositories({ status: 'error', message: error.message });
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  useEffect(() => {
    if (!selectedRepository) {
      setRuns(null);
      return;
    }
    let cancelled = false;
    setRuns({ status: 'loading' });
    fetchAnalysisRuns(selectedRepository)
      .then((data) => {
        if (!cancelled) setRuns({ status: 'loaded', data });
      })
      .catch((error: Error) => {
        if (!cancelled) setRuns({ status: 'error', message: error.message });
      });
    return () => {
      cancelled = true;
    };
  }, [selectedRepository, refreshKey]);

  return (
    <section className="eviz-card analysis-runs" aria-labelledby="analysis-runs-title">
      <header className="eviz-card-header">
        <h6 className="eviz-card-title" id="analysis-runs-title">
          Analysis Runs
        </h6>
      </header>
      <div className="eviz-card-body">
        {repositories.status === 'loading' && <p className="eviz-hint analysis-runs-message">Loading repositories…</p>}
        {repositories.status === 'error' && (
          <p className="eviz-hint analysis-runs-message">Could not load repositories: {repositories.message}</p>
        )}
        {repositories.status === 'loaded' && repositories.data.length === 0 && (
          <p className="eviz-hint analysis-runs-message">No repository was analyzed in this landscape yet.</p>
        )}
        {repositories.status === 'loaded' && repositories.data.length > 0 && (
          <>
            <div className="eviz-row">
              <label className="eviz-label" htmlFor="analysis-runs-repository">
                Repository
              </label>
              <select
                id="analysis-runs-repository"
                className="eviz-select grow"
                value={selectedRepository}
                onChange={(e) => setSelectedRepository(e.target.value)}
              >
                {repositories.data.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            {runs?.status === 'loading' && <p className="eviz-hint analysis-runs-message">Loading analysis runs…</p>}
            {runs?.status === 'error' && (
              <p className="eviz-hint analysis-runs-message">Could not load analysis runs: {runs.message}</p>
            )}
            {runs?.status === 'loaded' && runs.data.length === 0 && (
              <p className="eviz-hint analysis-runs-message">
                No analysis run is recorded for this repository. Runs are recorded since the analyzer reports its
                configuration.
              </p>
            )}
            {runs?.status === 'loaded' && runs.data.map((run) => <AnalysisRunDetails key={run.startTime} run={run} />)}
          </>
        )}
      </div>
    </section>
  );
};

const AnalysisRunDetails = ({ run }: { run: AnalysisRun }) => {
  const startTime = new Date(run.startTime);
  const summary = [
    Number.isNaN(startTime.getTime()) ? run.startTime : startTimeFormat.format(startTime),
    run.configuration.analyzeAllBranches ? 'all branches' : run.configuration.branch,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <details className="code-analysis-details analysis-run">
      <summary>{summary}</summary>
      <table className="eviz-properties">
        <tbody>
          <tr>
            <th scope="row">Started</th>
            <td>{run.startTime}</td>
          </tr>
          {describeAnalysisConfiguration(run.configuration).map(({ label, value }) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
};
