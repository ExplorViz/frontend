import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  AnalysisConfiguration,
  describeAnalysisConfiguration,
} from 'explorviz-frontend/src/utils/code-analysis/analysis-runs';

const defaults: AnalysisConfiguration = {
  analyzeAllBranches: false,
  includeDataStructures: true,
  firstParentCommitsOnly: true,
  skipCommitsWithoutRelevantFileChanges: false,
  anonymized: false,
  fetchSocialData: false,
  syncSocialWindow: true,
};

const asMap = (configuration: AnalysisConfiguration) =>
  Object.fromEntries(describeAnalysisConfiguration(configuration).map(({ label, value }) => [label, value]));

test('options that were not configured are left out, switches are always listed', () => {
  const properties = asMap({ ...defaults, branch: 'main' });

  assert.equal(properties['Branch'], 'main');
  assert.equal(properties['Include Data Structures'], 'yes');
  assert.equal(properties['Analyze All Branches'], 'no');
  assert.equal(properties['Commit Sampling'], 'disabled');
  assert.equal(properties['Start Commit'], undefined);
  assert.equal(properties['Analyze Commit Count'], undefined);
  assert.equal(properties['Social Fetch Time Frame'], undefined);
});

test('the configuration is described with the labels of the analysis form', () => {
  const properties = asMap({
    ...defaults,
    runMode: 'ci',
    applicationPaths: { web: 'frontend', api: '' },
    commitAnalysisLimit: 100,
    commitSamplingPeriod: 'WEEK',
    fetchSocialData: true,
    socialDataTimeFrameDays: 30,
  });

  assert.equal(properties['Run Mode'], 'CI pipeline');
  assert.equal(properties['Applications'], 'api (repository root), web (frontend)');
  assert.equal(properties['Analyze Commit Count'], '100');
  assert.equal(properties['Commit Sampling'], 'first commit per week');
  assert.equal(properties['Social Fetch Time Frame'], '30 days');
  assert.equal(properties['Sync Social Window'], 'yes');
});

test('interval sampling names the interval', () => {
  assert.equal(asMap({ ...defaults, commitSamplingInterval: 5 })['Commit Sampling'], 'one of every 5 commits');
});
