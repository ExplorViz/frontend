import { PlusIcon, TrashIcon } from '@primer/octicons-react';
import SettingLabel from 'explorviz-frontend/src/components/right-panel/settings/setting-label';
import WideCheckbox from 'explorviz-frontend/src/components/right-panel/settings/wide-checkbox';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { getCodeAnalyzerUrl } from 'explorviz-frontend/src/utils/code-analysis/code-analyzer-url';
import generateUuidv4 from 'explorviz-frontend/src/utils/uuid';
import React, { useEffect, useMemo, useState } from 'react';
import { Spinner } from 'react-bootstrap';
import { useSearchParams } from 'react-router-dom';
import CreatableSelect from 'react-select/creatable';

const codeAnalyzerUrl = getCodeAnalyzerUrl();

// Above the icon, where the long help texts can shift sideways to stay on screen
const TOOLTIP_PLACEMENT = 'top';

type InputOption = {
  label: string;
  value: string;
};

type ApplicationSpec = {
  name: string;
  root: string;
};

type LocalRepositoryInfo = {
  path: string;
  branches: string[];
};

type RepoType = 'remote' | 'local';

type CommitSamplingPeriod = 'DAY' | 'WEEK' | 'MONTH' | 'YEAR';

/** Empty while sampling is disabled */
type CommitSampling = '' | 'INTERVAL' | CommitSamplingPeriod;

interface AnalysisRequestPayload {
  repoPath?: string;
  repoRemoteUrl?: string;
  username?: string;
  password?: string;
  branch?: string;
  analyzeAllBranches: boolean;
  includeInAnalysisExpressions?: string;
  excludeFromAnalysisExpressions?: string;
  startCommit?: string;
  endCommit?: string;
  commitAnalysisLimit?: number;
  commitSamplingInterval?: number;
  commitSamplingPeriod?: CommitSamplingPeriod;
  maxLocForFullAnalysis?: number;
  firstParentCommitsOnly: boolean;
  landscapeToken: string;
  applications?: ApplicationSpec[];
  includeDataStructures: boolean;
  sendToRemote: boolean;
  anonymize: boolean;
  fetchSocialData: boolean;
  syncSocialWindow: boolean;
  fetchEndDate?: string;
  socialDataTimeFrameDays?: number;
}

type Props = {
  landscapeToken?: string;
  assignRandomToken?: boolean;
  onSubmitSuccess?: (landscapeToken: string) => void;
};

const EXAMPLE_INCLUSION_EXPRESSIONS: InputOption[] = [
  { value: 'src/main/java/**', label: 'src/main/java/**' },
  { value: 'src/main/kotlin/**', label: 'src/main/kotlin/**' },
  { value: 'regex:.*Model\\.java', label: 'regex:.*Model\\.java' },
  { value: 'src/**/*.ts', label: 'src/**/*.ts' },
  { value: 'src/**/*.tsx', label: 'src/**/*.tsx' },
  { value: 'src/**/*.cpp', label: 'src/**/*.cpp' },
];

const EXAMPLE_EXCLUSION_EXPRESSIONS: InputOption[] = [
  { value: '**/*.min.js', label: '**/*.min.js' },
  { value: '**/*.bundle.js', label: '**/*.bundle.js' },
  { value: '**/*.chunk.js', label: '**/*.chunk.js' },
  { value: '**/*.d.ts', label: '**/*.d.ts' },
  { value: '**/node_modules/**', label: '**/node_modules/**' },
  { value: '**/dist/**', label: '**/dist/**' },
  { value: '**/target/**', label: '**/target/**' },
  { value: '**/build/**', label: '**/build/**' },
  { value: '**/bin/**', label: '**/bin/**' },
  { value: 'regex:.*Test\\.java', label: 'regex:.*Test\\.java' },
];

const FILTER_EXAMPLES = [
  {
    expression: 'src/main/java/**',
    description: 'Matches all files and subdirectories under src/main/java.',
  },
  {
    expression: '**/*.java,**/*.kt',
    description: 'Matches every .java or .kt file.',
  },
  {
    expression: 'some/*/*/path/**',
    description: 'Matches files in paths with exactly 2 directory levels between some and path.',
  },
  {
    expression: '**/target/**',
    description: 'Matches any target folder and its contents (may be useful for exclusion).',
  },
  {
    expression: 'regex:.*Test\\.java',
    description: 'Regular expression that matches all Java test files (ending in Test.java) anywhere.',
  },
];

type ApplicationRow = ApplicationSpec & { id: string };
const createApplicationRow = (): ApplicationRow => ({
  id: crypto.randomUUID(),
  name: '',
  root: '',
});

function buildPayload(
  repoType: RepoType,
  formData: Omit<
    AnalysisRequestPayload,
    | 'includeDataStructures'
    | 'sendToRemote'
    | 'anonymize'
    | 'fetchSocialData'
    | 'syncSocialWindow'
    | 'firstParentCommitsOnly'
    | 'analyzeAllBranches'
    | 'commitSamplingPeriod'
  > & {
    commitSampling: CommitSampling;
    includeDataStructures: boolean;
    sendToRemote: boolean;
    anonymize: boolean;
    fetchSocialData: boolean;
    syncSocialWindow: boolean;
    firstParentCommitsOnly: boolean;
    analyzeAllBranches: boolean;
  },
  inclusionExpressions: readonly InputOption[],
  exclusionExpressions: readonly InputOption[],
  applications: ApplicationSpec[]
): Partial<AnalysisRequestPayload> {
  const payload: Partial<AnalysisRequestPayload> = {
    includeDataStructures: formData.includeDataStructures,
    sendToRemote: formData.sendToRemote,
    anonymize: formData.anonymize,
    fetchSocialData: formData.fetchSocialData && !formData.anonymize,
    syncSocialWindow: formData.syncSocialWindow,
    firstParentCommitsOnly: formData.firstParentCommitsOnly,
    analyzeAllBranches: formData.analyzeAllBranches,
  };

  const landscapeToken = formData.landscapeToken.trim();
  if (landscapeToken) {
    payload.landscapeToken = landscapeToken;
  }

  if (repoType === 'local' && formData.repoPath?.trim()) {
    payload.repoPath = formData.repoPath.trim();
  } else if (repoType === 'remote' && formData.repoRemoteUrl?.trim()) {
    payload.repoRemoteUrl = formData.repoRemoteUrl.trim();
  }

  if (formData.username?.trim()) {
    payload.username = formData.username.trim();
  }
  if (formData.password?.trim()) {
    payload.password = formData.password.trim();
  }
  // The branch and the commit range only apply to a single-branch analysis
  if (!formData.analyzeAllBranches) {
    if (formData.branch?.trim()) {
      payload.branch = formData.branch.trim();
    }
    if (formData.startCommit?.trim()) {
      payload.startCommit = formData.startCommit.trim();
    }
    if (formData.endCommit?.trim()) {
      payload.endCommit = formData.endCommit.trim();
    }
  }

  if (formData.commitAnalysisLimit !== undefined && formData.commitAnalysisLimit > 0) {
    payload.commitAnalysisLimit = formData.commitAnalysisLimit;
  }
  if (formData.maxLocForFullAnalysis !== undefined && formData.maxLocForFullAnalysis > 0) {
    payload.maxLocForFullAnalysis = formData.maxLocForFullAnalysis;
  }
  // The social options only apply when social data is fetched
  if (payload.fetchSocialData) {
    if (formData.fetchEndDate?.trim()) {
      payload.fetchEndDate = formData.fetchEndDate.trim();
    }
    if (formData.socialDataTimeFrameDays !== undefined && formData.socialDataTimeFrameDays > 0) {
      payload.socialDataTimeFrameDays = formData.socialDataTimeFrameDays;
    }
  }
  if (formData.commitSampling === 'INTERVAL') {
    if (formData.commitSamplingInterval !== undefined && formData.commitSamplingInterval > 1) {
      payload.commitSamplingInterval = formData.commitSamplingInterval;
    }
  } else if (formData.commitSampling) {
    payload.commitSamplingPeriod = formData.commitSampling;
  }

  if (inclusionExpressions.length > 0) {
    payload.includeInAnalysisExpressions = inclusionExpressions.map((opt) => opt.value).join(',');
  }
  if (exclusionExpressions.length > 0) {
    payload.excludeFromAnalysisExpressions = exclusionExpressions.map((opt) => opt.value).join(',');
  }

  const resolvedApplications = applications
    .map((app) => ({
      name: app.name.trim(),
      root: app.root.trim(),
    }))
    .filter((app) => app.name.length > 0);

  if (resolvedApplications.length > 0) {
    payload.applications = resolvedApplications;
  }

  return payload;
}

export default function CodeAnalysisTriggerForm({ landscapeToken, assignRandomToken = false, onSubmitSuccess }: Props) {
  const [searchParams] = useSearchParams();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [repoType, setRepoType] = useState<RepoType>('remote');
  const [exclusionExpressions, setExclusionExpressions] = useState<readonly InputOption[]>([]);
  const [inclusionExpressions, setInclusionExpressions] = useState<readonly InputOption[]>([]);
  const [applications, setApplications] = useState<ApplicationRow[]>(() => [createApplicationRow()]);
  const [localRepositories, setLocalRepositories] = useState<LocalRepositoryInfo[]>([]);
  const [localRepositoriesLoading, setLocalRepositoriesLoading] = useState(false);
  const [localRepositoriesError, setLocalRepositoriesError] = useState<string | null>(null);

  const [generatedToken] = useState(() => (assignRandomToken ? generateUuidv4() : ''));

  const externalLandscapeToken = useMemo(() => {
    return landscapeToken || searchParams.get('landscapeToken') || '';
  }, [searchParams, landscapeToken]);

  const landscapeTokenValue = useMemo(() => {
    if (externalLandscapeToken) {
      return externalLandscapeToken;
    }
    if (assignRandomToken) {
      return generatedToken;
    }
    return '';
  }, [externalLandscapeToken, assignRandomToken, generatedToken]);

  const [formData, setFormData] = useState({
    landscapeToken: landscapeTokenValue,
    repoRemoteUrl: '',
    repoPath: '',
    username: '',
    password: '',
    branch: '',
    analyzeAllBranches: false,
    startCommit: '',
    endCommit: '',
    commitAnalysisLimit: 1 as number | undefined,
    commitSamplingInterval: undefined as number | undefined,
    commitSampling: '' as CommitSampling,
    maxLocForFullAnalysis: undefined as number | undefined,
    firstParentCommitsOnly: true,
    fetchEndDate: '',
    socialDataTimeFrameDays: undefined as number | undefined,
    includeDataStructures: true,
    sendToRemote: true,
    anonymize: false,
    fetchSocialData: false,
    syncSocialWindow: true,
  });

  useEffect(() => {
    if (landscapeTokenValue) {
      setFormData((prev) => ({
        ...prev,
        landscapeToken: landscapeTokenValue,
      }));
    }
  }, [landscapeTokenValue]);

  const selectedLocalRepository = useMemo(
    () => localRepositories.find((repository) => repository.path === formData.repoPath),
    [localRepositories, formData.repoPath]
  );

  const payloadPreview = useMemo(
    () => buildPayload(repoType, formData, inclusionExpressions, exclusionExpressions, applications),
    [repoType, formData, inclusionExpressions, exclusionExpressions, applications]
  );

  const loadLocalRepositories = async () => {
    setLocalRepositoriesLoading(true);
    setLocalRepositoriesError(null);

    try {
      const response = await fetch(`${codeAnalyzerUrl}/api/analysis/local-repositories`);
      if (!response.ok) {
        throw new Error('Unable to load cloned repositories.');
      }

      const repositories = (await response.json()) as LocalRepositoryInfo[];
      setLocalRepositories(repositories);
    } catch (error: any) {
      setLocalRepositories([]);
      setLocalRepositoriesError(error.message || 'Unable to load cloned repositories.');
    } finally {
      setLocalRepositoriesLoading(false);
    }
  };

  useEffect(() => {
    if (repoType === 'local') {
      loadLocalRepositories();
    }
  }, [repoType]);

  const handleInputChange = (field: keyof typeof formData, value: string | boolean | number | undefined) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleApplicationChange = (index: number, field: keyof ApplicationSpec, value: string) => {
    setApplications((prev) =>
      prev.map((application, currentIndex) =>
        currentIndex === index ? { ...application, [field]: value } : application
      )
    );
  };

  const addApplicationRow = () => {
    setApplications((prev) => [...prev, createApplicationRow()]);
  };

  const removeApplicationRow = (index: number) => {
    if (applications.length <= 1) {
      useToastHandlerStore.getState().showErrorToastMessage('Keep at least one application row.');
      return;
    }
    setApplications((prev) => prev.filter((_, currentIndex) => currentIndex !== index));
  };

  const resetForm = () => {
    setFormData({
      landscapeToken: landscapeTokenValue,
      repoRemoteUrl: '',
      repoPath: '',
      username: '',
      password: '',
      branch: '',
      analyzeAllBranches: false,
      startCommit: '',
      endCommit: '',
      commitAnalysisLimit: 1,
      commitSamplingInterval: undefined,
      commitSampling: '',
      maxLocForFullAnalysis: undefined,
      firstParentCommitsOnly: true,
      fetchEndDate: '',
      socialDataTimeFrameDays: undefined,
      includeDataStructures: true,
      sendToRemote: true,
      anonymize: false,
      fetchSocialData: false,
      syncSocialWindow: true,
    });
    setRepoType('remote');
    setInclusionExpressions([]);
    setExclusionExpressions([]);
    setApplications([createApplicationRow()]);
  };

  const handleSubmit = async (e: React.SubmitEvent) => {
    e.preventDefault();

    const requestBody = buildPayload(repoType, formData, inclusionExpressions, exclusionExpressions, applications);

    if (!requestBody.repoPath && !requestBody.repoRemoteUrl) {
      useToastHandlerStore.getState().showErrorToastMessage('Provide either a local repository path or a remote URL.');
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch(`${codeAnalyzerUrl}/api/analysis/trigger`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      if (response.ok) {
        const message = await response.text();
        useToastHandlerStore.getState().showSuccessToastMessage(message || 'Analysis triggered successfully');

        resetForm();
        onSubmitSuccess?.(requestBody.landscapeToken || landscapeTokenValue);
      } else {
        const errorMessage = await response.text();
        useToastHandlerStore.getState().showErrorToastMessage(`Analysis failed: ${errorMessage}`);
      }
    } catch (error: any) {
      useToastHandlerStore
        .getState()
        .showErrorToastMessage(`Failed to trigger analysis: ${error.message || 'Network error'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const parseOptionalInt = (value: string) => (value === '' ? undefined : parseInt(value, 10));

  return (
    <form className="eviz-stack code-analysis-trigger-form" onSubmit={handleSubmit}>
      <FormGroup id="code-analysis-repository" title="Repository">
        <div className="eviz-row">
          <span className="eviz-label">Source</span>
          <div className="eviz-control">
            <div className="eviz-segmented" role="radiogroup" aria-label="Repository source">
              <label htmlFor="repo-type-remote" title="Clone and analyze a repository from a remote URL.">
                <input
                  type="radio"
                  id="repo-type-remote"
                  name="repoType"
                  checked={repoType === 'remote'}
                  onChange={() => setRepoType('remote')}
                />
                <span>Remote</span>
              </label>
              <label htmlFor="repo-type-local" title="Analyze a repository already present on the local file system.">
                <input
                  type="radio"
                  id="repo-type-local"
                  name="repoType"
                  checked={repoType === 'local'}
                  onChange={() => setRepoType('local')}
                />
                <span>Local</span>
              </label>
            </div>
          </div>
        </div>

        {repoType === 'remote' ? (
          <>
            <StackedField
              id="code-analysis-remote-url"
              label="Remote Repository URL (required)"
              help="The URL of the Git repository to analyze. Supports HTTPS and SSH formats (e.g., git@github.com:org/project.git)."
            >
              <input
                id="code-analysis-remote-url"
                className="eviz-input"
                type="text"
                placeholder="https://github.com/org/project.git or git@github.com:org/project.git"
                value={formData.repoRemoteUrl}
                onChange={(e) => handleInputChange('repoRemoteUrl', e.target.value)}
              />
            </StackedField>

            <StackedField
              id="code-analysis-username"
              label="Username"
              help="Optional: Username for authenticating with the remote repository."
            >
              <input
                id="code-analysis-username"
                className="eviz-input"
                type="text"
                autoComplete="username"
                value={formData.username}
                onChange={(e) => handleInputChange('username', e.target.value)}
              />
            </StackedField>

            <StackedField
              id="code-analysis-password"
              label="Password / Token"
              help="Optional: Password or Personal Access Token for authentication."
            >
              <input
                id="code-analysis-password"
                className="eviz-input"
                type="password"
                autoComplete="current-password"
                value={formData.password}
                onChange={(e) => handleInputChange('password', e.target.value)}
              />
            </StackedField>
          </>
        ) : (
          <StackedField
            id="code-analysis-local-repository"
            label="Local Repository (required)"
            help="A repository below the local cloned-repositories folder. The selected value is submitted relative to that folder."
          >
            <select
              id="code-analysis-local-repository"
              className="eviz-select grow"
              value={formData.repoPath}
              disabled={localRepositoriesLoading}
              onChange={(e) => {
                handleInputChange('repoPath', e.target.value);
                handleInputChange('branch', '');
              }}
            >
              <option value="">
                {localRepositoriesLoading
                  ? 'Loading cloned repositories...'
                  : localRepositoriesError
                    ? localRepositoriesError
                    : localRepositories.length === 0
                      ? 'No cloned repositories found'
                      : 'Select a cloned repository'}
              </option>
              {localRepositories.map((repository) => (
                <option key={repository.path} value={repository.path}>
                  {repository.path}
                </option>
              ))}
            </select>
          </StackedField>
        )}

        <SwitchField
          label="Analyze All Branches"
          help="When enabled, every branch of the repository is analyzed, starting with the default (remote) or current (local) branch. Each commit is analyzed once, on the first branch that contains it. The commit count and sampling apply per branch."
          checked={formData.analyzeAllBranches}
          onChange={(checked) => handleInputChange('analyzeAllBranches', checked)}
        />

        {!formData.analyzeAllBranches && (
          <>
            <StackedField
              id="code-analysis-branch"
              label="Branch"
              help={
                repoType === 'remote'
                  ? "The branch to analyze. Uses default branch if none is given (usually 'main' or 'master')."
                  : 'The branch to analyze from the selected local repository. Uses the current branch if none is selected.'
              }
            >
              {repoType === 'remote' ? (
                <input
                  id="code-analysis-branch"
                  className="eviz-input"
                  type="text"
                  placeholder="default"
                  value={formData.branch}
                  onChange={(e) => handleInputChange('branch', e.target.value)}
                />
              ) : (
                <select
                  id="code-analysis-branch"
                  className="eviz-select grow"
                  value={formData.branch}
                  disabled={!selectedLocalRepository}
                  onChange={(e) => handleInputChange('branch', e.target.value)}
                >
                  <option value="">
                    {!selectedLocalRepository
                      ? 'Select a repository first'
                      : selectedLocalRepository.branches.length === 0
                        ? 'No branches found'
                        : 'Use current branch'}
                  </option>
                  {selectedLocalRepository?.branches.map((branch) => (
                    <option key={branch} value={branch}>
                      {branch}
                    </option>
                  ))}
                </select>
              )}
            </StackedField>

            <StackedField
              id="code-analysis-start-commit"
              label="Start Commit"
              help="Optional: The hash of the commit where the analysis should start."
            >
              <input
                id="code-analysis-start-commit"
                className="eviz-input"
                type="text"
                placeholder="Oldest Commit"
                value={formData.startCommit}
                onChange={(e) => handleInputChange('startCommit', e.target.value)}
              />
            </StackedField>

            <StackedField
              id="code-analysis-end-commit"
              label="End Commit"
              help="Optional: The hash of the commit where the analysis should end."
            >
              <input
                id="code-analysis-end-commit"
                className="eviz-input"
                type="text"
                placeholder="Newest Commit"
                value={formData.endCommit}
                onChange={(e) => handleInputChange('endCommit', e.target.value)}
              />
            </StackedField>
          </>
        )}

        <InlineField
          id="code-analysis-commit-limit"
          label="Analyze Commit Count"
          help="Determines how many of the newest commits should be analyzed (remote and local). Applies per branch when analyzing all branches."
        >
          <input
            id="code-analysis-commit-limit"
            className="eviz-number"
            type="number"
            min={1}
            placeholder="all"
            value={formData.commitAnalysisLimit ?? ''}
            onChange={(e) => handleInputChange('commitAnalysisLimit', parseOptionalInt(e.target.value))}
          />
        </InlineField>

        <InlineField
          id="code-analysis-max-loc"
          label="Max LOC for Full Analysis"
          help="Optional limit on lines of code for full source analysis. Files with more lines are still included, but only programming language, LOC, and size are computed. Leave empty to analyze all files fully."
        >
          <input
            id="code-analysis-max-loc"
            className="eviz-number"
            type="number"
            min={1}
            placeholder="all"
            value={formData.maxLocForFullAnalysis ?? ''}
            onChange={(e) => handleInputChange('maxLocForFullAnalysis', parseOptionalInt(e.target.value))}
          />
        </InlineField>

        <SwitchField
          label="First-Parent Commits Only"
          help="When enabled, only commits on the first-parent chain are analyzed. Commits from merged feature branches are excluded. When analyzing all branches, they are instead attributed to their feature branch, as long as it still exists; when disabled, they belong to the branch they were merged into."
          checked={formData.firstParentCommitsOnly}
          onChange={(checked) => handleInputChange('firstParentCommitsOnly', checked)}
        />
      </FormGroup>

      <FormGroup id="code-analysis-filters" title="Filters">
        <StackedField
          id="code-analysis-inclusion"
          label="Inclusion Search Expressions"
          help="Limit the analysis to specific subdirectories or files within the repository using a comma-separated list of search expressions relative to the repository root. If empty, all files will be included."
        >
          <CreatableSelect<InputOption, true>
            inputId="code-analysis-inclusion"
            className="eviz-creatable"
            classNamePrefix="eviz-creatable"
            // Rendered outside the card, which would clip it
            menuPortalTarget={document.body}
            menuPlacement="auto"
            isMulti
            options={EXAMPLE_INCLUSION_EXPRESSIONS}
            value={inclusionExpressions}
            onChange={(newValue) => setInclusionExpressions(newValue)}
            getNewOptionData={(inputValue) => ({
              value: inputValue,
              label: inputValue,
            })}
            placeholder="Include all"
            noOptionsMessage={() => 'Type an expression or select a default...'}
          />
        </StackedField>

        <StackedField
          id="code-analysis-exclusion"
          label="Exclusion Search Expressions"
          help="Exclude specific subdirectories or files from the analysis using a comma-separated list of search expressions relative to the repository root. If empty, no files will be excluded."
        >
          <CreatableSelect<InputOption, true>
            inputId="code-analysis-exclusion"
            className="eviz-creatable"
            classNamePrefix="eviz-creatable"
            // Rendered outside the card, which would clip it
            menuPortalTarget={document.body}
            menuPlacement="auto"
            isMulti
            options={EXAMPLE_EXCLUSION_EXPRESSIONS}
            value={exclusionExpressions}
            onChange={(newValue) => setExclusionExpressions(newValue)}
            getNewOptionData={(inputValue) => ({
              value: inputValue,
              label: inputValue,
            })}
            placeholder="Exclude none"
            noOptionsMessage={() => 'Type an expression or select a default...'}
          />
        </StackedField>

        <details className="code-analysis-details">
          <summary>Example expressions</summary>
          <dl className="code-analysis-examples">
            {FILTER_EXAMPLES.map((example) => (
              <div key={example.expression}>
                <dt>
                  <code>{example.expression}</code>
                </dt>
                <dd>{example.description}</dd>
              </div>
            ))}
          </dl>
        </details>

        <InlineField
          id="code-analysis-sampling"
          label="Commit Sampling"
          help="Analyze only a sample of the commits: every Nth commit (interval), or the first commit in each day, week, month, or year. Commits that are not selected are skipped."
        >
          <select
            id="code-analysis-sampling"
            className="eviz-select"
            value={formData.commitSampling}
            onChange={(e) => handleInputChange('commitSampling', e.target.value as CommitSampling)}
          >
            <option value="">disabled</option>
            <option value="INTERVAL">Interval</option>
            <option value="DAY">Day</option>
            <option value="WEEK">Week</option>
            <option value="MONTH">Month</option>
            <option value="YEAR">Year</option>
          </select>
        </InlineField>

        {formData.commitSampling === 'INTERVAL' && (
          <InlineField
            id="code-analysis-sampling-interval"
            label="Commit Sampling Interval"
            help="Analyze every Nth commit (e.g. 5 = commits 1, 6, 11, …)."
          >
            <input
              id="code-analysis-sampling-interval"
              className="eviz-number"
              type="number"
              min={2}
              placeholder="N"
              value={formData.commitSamplingInterval ?? ''}
              onChange={(e) => handleInputChange('commitSamplingInterval', parseOptionalInt(e.target.value))}
            />
          </InlineField>
        )}
      </FormGroup>

      <FormGroup id="code-analysis-configuration" title="Analysis Configuration">
        <div className="eviz-row stacked">
          <SettingLabel
            name="Applications"
            tooltipPlacement={TOOLTIP_PLACEMENT}
            description="One or more logical applications: each has a name and an optional project root path relative to the repository root. Use multiple rows for monorepos."
          />
          {applications.map((application, index) => (
            <div key={application.id} className="code-analysis-application">
              <input
                className="eviz-input"
                type="text"
                aria-label="Application name"
                placeholder="Name, e.g. order-service"
                value={application.name}
                onChange={(e) => handleApplicationChange(index, 'name', e.target.value)}
              />
              <input
                className="eviz-input"
                type="text"
                aria-label="Application root"
                placeholder="Root, relative to repo root, optional"
                value={application.root}
                onChange={(e) => handleApplicationChange(index, 'root', e.target.value)}
              />
              <button
                type="button"
                className="eviz-icon-button danger"
                onClick={() => removeApplicationRow(index)}
                title="Remove application"
                aria-label="Remove application"
              >
                <TrashIcon size={14} />
              </button>
            </div>
          ))}
          <div>
            <button type="button" className="eviz-button" onClick={addApplicationRow}>
              <PlusIcon size={14} />
              Add application
            </button>
          </div>
        </div>

        <StackedField
          id="code-analysis-landscape-token"
          label="Landscape Token"
          help="The landscape token for the ExplorViz software landscape."
        >
          <input
            id="code-analysis-landscape-token"
            className="eviz-input"
            type={externalLandscapeToken ? 'text' : 'password'}
            placeholder="mytokenvalue"
            value={formData.landscapeToken}
            onChange={(e) => handleInputChange('landscapeToken', e.target.value)}
            readOnly={!!externalLandscapeToken}
          />
          <small className="eviz-hint">
            {externalLandscapeToken
              ? 'Using current landscape token'
              : assignRandomToken
                ? 'A random landscape token was generated for this analysis'
                : 'No landscape token selected'}
          </small>
        </StackedField>

        <SwitchField
          label="Include Data Structures"
          help="Whether to include classes, functions, and parameters in exported file data. Metrics are always computed; when disabled, only file-level metadata and metrics are sent."
          checked={formData.includeDataStructures}
          onChange={(checked) => handleInputChange('includeDataStructures', checked)}
        />
        <SwitchField
          label="Send Results via gRPC"
          help="Whether to push the analysis results to the landscape-service."
          checked={formData.sendToRemote}
          onChange={(checked) => handleInputChange('sendToRemote', checked)}
        />
        <SwitchField
          label="Pseudonymize Contributors"
          help="Replaces contributor names and emails with pseudonyms and skips social data. Code structure, commit hashes and the repository URL are kept, so data of public repositories can still be traced back to its origin."
          checked={formData.anonymize}
          onChange={(checked) => handleInputChange('anonymize', checked)}
        />

        <SwitchField
          label="Fetch Social Data"
          help="Whether to fetch social data."
          checked={formData.fetchSocialData && !formData.anonymize}
          disabled={formData.anonymize}
          onChange={(checked) => handleInputChange('fetchSocialData', checked)}
        />

        {formData.fetchSocialData && !formData.anonymize && (
          <>
            <StackedField
              id="code-analysis-fetch-end-date"
              label="Social Fetch End Date"
              help="Optional: Date to end fetching social data (e.g. 2026-05-10 or ISO timestamp)."
            >
              <input
                id="code-analysis-fetch-end-date"
                className="eviz-input"
                type="text"
                placeholder="current date"
                value={formData.fetchEndDate}
                onChange={(e) => handleInputChange('fetchEndDate', e.target.value)}
              />
            </StackedField>

            <InlineField
              id="code-analysis-social-time-frame"
              label="Social Fetch Time Frame"
              help="How many days in the past social data will be fetched."
            >
              <input
                id="code-analysis-social-time-frame"
                className="eviz-number"
                type="number"
                min={1}
                placeholder="365"
                value={formData.socialDataTimeFrameDays ?? ''}
                onChange={(e) => handleInputChange('socialDataTimeFrameDays', parseOptionalInt(e.target.value))}
              />
            </InlineField>

            <SwitchField
              label="Sync Social Window"
              help="When enabled, the social data fetch window is derived from the date range of the analyzed commits instead of the fixed end date time frame above."
              checked={formData.syncSocialWindow}
              onChange={(checked) => handleInputChange('syncSocialWindow', checked)}
            />
          </>
        )}
      </FormGroup>

      <section className="eviz-card">
        <details className="code-analysis-details">
          <summary>Payload Preview (read-only)</summary>
          <pre className="code-analysis-payload">{JSON.stringify(payloadPreview, null, 2)}</pre>
        </details>
      </section>

      <div className="code-analysis-submit-row">
        <button className="eviz-button primary" type="submit" disabled={isSubmitting}>
          {isSubmitting ? (
            <>
              <Spinner as="span" animation="border" size="sm" role="status" aria-hidden="true" />
              Analyzing...
            </>
          ) : (
            'Run Analysis'
          )}
        </button>
      </div>
    </form>
  );
}

/** A card of the form with a title band. */
function FormGroup({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section className="eviz-card" aria-labelledby={`${id}-title`}>
      <header className="eviz-card-header">
        <h6 className="eviz-card-title" id={`${id}-title`}>
          {title}
        </h6>
      </header>
      <div className="eviz-card-body">{children}</div>
    </section>
  );
}

type FieldProps = { id: string; label: string; help: string; children: React.ReactNode };

/** A field with its label above, for wide values. */
function StackedField({ id, label, help, children }: FieldProps) {
  return (
    <div className="eviz-row stacked">
      <SettingLabel name={label} description={help} htmlFor={id} tooltipPlacement={TOOLTIP_PLACEMENT} />
      {children}
    </div>
  );
}

/** A field with its label beside, for short values. */
function InlineField({ id, label, help, children }: FieldProps) {
  return (
    <div className="eviz-row">
      <SettingLabel name={label} description={help} htmlFor={id} tooltipPlacement={TOOLTIP_PLACEMENT} />
      <div className="eviz-control">{children}</div>
    </div>
  );
}

function SwitchField({
  label,
  help,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  help: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="eviz-row">
      <SettingLabel name={label} description={help} tooltipPlacement={TOOLTIP_PLACEMENT} />
      {/* A disabled fieldset disables the switch, which has no disabled prop */}
      <fieldset className="eviz-control" disabled={disabled}>
        <WideCheckbox value={checked} label={label} onToggle={onChange} />
      </fieldset>
    </div>
  );
}
