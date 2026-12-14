import { describe, expect, it } from 'vitest';
import {
  buildRemoteCommitUrl,
  buildRemoteCompareUrl,
} from 'explorviz-frontend/src/utils/landscape/repository-file-url';

describe('buildRemoteCommitUrl', () => {
  it('links to the commit page of GitHub, GitLab and Bitbucket', () => {
    expect(buildRemoteCommitUrl('https://github.com/org/repo.git', 'abc')).toBe(
      'https://github.com/org/repo/commit/abc'
    );
    expect(buildRemoteCommitUrl('https://gitlab.example.com/org/repo', 'abc')).toBe(
      'https://gitlab.example.com/org/repo/-/commit/abc'
    );
    expect(buildRemoteCommitUrl('https://bitbucket.org/org/repo', 'abc')).toBe(
      'https://bitbucket.org/org/repo/commits/abc'
    );
  });

  it('has no link without a remote or on an unknown host', () => {
    expect(buildRemoteCommitUrl(undefined, 'abc')).toBeUndefined();
    expect(buildRemoteCommitUrl('https://git.example.com/org/repo', 'abc')).toBeUndefined();
  });
});

describe('buildRemoteCompareUrl', () => {
  it('compares the older with the newer commit', () => {
    expect(buildRemoteCompareUrl('https://github.com/org/repo', 'old', 'new')).toBe(
      'https://github.com/org/repo/compare/old...new'
    );
  });
});
