/** Configuration of an analysis run as the code analyzer reported it. Options that were not configured are missing. */
export type AnalysisConfiguration = {
  runMode?: string;
  repositoryPath?: string;
  repositoryUrl?: string;
  branch?: string;
  analyzeAllBranches: boolean;
  includeExpressions?: string;
  excludeExpressions?: string;
  applicationPaths?: Record<string, string>;
  includeDataStructures: boolean;
  startCommit?: string;
  endCommit?: string;
  commitAnalysisLimit?: number;
  commitSamplingInterval?: number;
  commitSamplingPeriod?: string;
  maxLocForFullAnalysis?: number;
  firstParentCommitsOnly: boolean;
  skipCommitsWithoutRelevantFileChanges: boolean;
  anonymized: boolean;
  fetchSocialData: boolean;
  syncSocialWindow: boolean;
  fetchEndDate?: string;
  socialDataTimeFrameDays?: number;
};

/** A run of the code analyzer on a repository. */
export type AnalysisRun = {
  /** ISO-8601 timestamp of when the run started. */
  startTime: string;
  configuration: AnalysisConfiguration;
};

export type AnalysisConfigurationProperty = { label: string; value: string };

const RUN_MODES: Record<string, string> = { api: 'Triggered via API', ci: 'CI pipeline' };

const yesNo = (value: boolean) => (value ? 'yes' : 'no');

function commitSampling(configuration: AnalysisConfiguration): string {
  if (configuration.commitSamplingPeriod) {
    return `first commit per ${configuration.commitSamplingPeriod.toLowerCase()}`;
  }
  if (configuration.commitSamplingInterval !== undefined) {
    return `one of every ${configuration.commitSamplingInterval} commits`;
  }
  return 'disabled';
}

function applications(applicationPaths: Record<string, string> | undefined): string | undefined {
  const entries = Object.entries(applicationPaths ?? {});
  if (entries.length === 0) {
    return undefined;
  }
  return entries
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, root]) => `${name} (${root || 'repository root'})`)
    .join(', ');
}

/**
 * The settings of an analysis run as label and value, labeled like the fields of the analysis form.
 * Options that were not configured are left out, switches are always listed.
 */
export function describeAnalysisConfiguration(configuration: AnalysisConfiguration): AnalysisConfigurationProperty[] {
  const properties: [string, string | number | undefined][] = [
    ['Run Mode', configuration.runMode && (RUN_MODES[configuration.runMode] ?? configuration.runMode)],
    ['Remote Repository URL', configuration.repositoryUrl],
    ['Local Repository', configuration.repositoryPath],
    ['Branch', configuration.branch],
    ['Analyze All Branches', yesNo(configuration.analyzeAllBranches)],
    ['Applications', applications(configuration.applicationPaths)],
    ['Start Commit', configuration.startCommit],
    ['End Commit', configuration.endCommit],
    ['Analyze Commit Count', configuration.commitAnalysisLimit],
    ['Commit Sampling', commitSampling(configuration)],
    ['First-Parent Commits Only', yesNo(configuration.firstParentCommitsOnly)],
    ['Skip Commits Without Relevant File Changes', yesNo(configuration.skipCommitsWithoutRelevantFileChanges)],
    ['Inclusion Search Expressions', configuration.includeExpressions],
    ['Exclusion Search Expressions', configuration.excludeExpressions],
    ['Max LOC for Full Analysis', configuration.maxLocForFullAnalysis],
    ['Include Data Structures', yesNo(configuration.includeDataStructures)],
    ['Pseudonymize Contributors', yesNo(configuration.anonymized)],
    ['Fetch Social Data', yesNo(configuration.fetchSocialData)],
  ];
  if (configuration.fetchSocialData) {
    properties.push(
      ['Social Fetch End Date', configuration.fetchEndDate],
      [
        'Social Fetch Time Frame',
        configuration.socialDataTimeFrameDays !== undefined
          ? `${configuration.socialDataTimeFrameDays} days`
          : undefined,
      ],
      ['Sync Social Window', yesNo(configuration.syncSocialWindow)]
    );
  }
  return properties
    .filter((entry): entry is [string, string | number] => entry[1] !== undefined && entry[1] !== '')
    .map(([label, value]) => ({ label, value: String(value) }));
}
