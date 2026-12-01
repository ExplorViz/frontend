import { useLandscapeTokenStore } from 'explorviz-frontend/src/stores/landscape-token';
import { Timestamp } from 'explorviz-frontend/src/utils/landscape-schemes/timestamp';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Stars mark Commits and Timestamps as interesting. They are a person's own state (ADR 0003): kept in
 * the browser per Landscape, never shared with a Room.
 */

export type StarredCommit = {
  repoName: string;
  /** Branch the Commit was starred on, used to show it again when jumping to it. */
  branchName: string;
  commitHash: string;
  note: string;
  starredAt: number;
};

export type StarredTimestamp = {
  /** Key of the runtime timeline the Timestamp belongs to (usually the cross-commit identifier). */
  commitId: string;
  /** Start of the starred Timestamp in nanoseconds since the Unix epoch, as a decimal string. */
  fromUnixNano: string;
  /** End (exclusive) of the starred Timestamp in nanoseconds since the Unix epoch, as a decimal string. */
  toUnixNano: string;
  note: string;
  starredAt: number;
};

export type LandscapeStars = {
  commits: StarredCommit[];
  timestamps: StarredTimestamp[];
};

export const EMPTY_LANDSCAPE_STARS: LandscapeStars = { commits: [], timestamps: [] };

type CommitRef = { repoName: string; branchName: string; commitHash: string };
type TimestampRef = { commitId: string; fromUnixNano: bigint; toUnixNano: bigint };

interface StarredPointsState {
  landscapes: Record<string, LandscapeStars>;
  starCommit: (landscapeToken: string, commit: CommitRef, note?: string) => void;
  unstarCommit: (landscapeToken: string, repoName: string, commitHash: string) => void;
  setCommitNote: (landscapeToken: string, repoName: string, commitHash: string, note: string) => void;
  starTimestamp: (landscapeToken: string, timestamp: TimestampRef, note?: string) => void;
  /** Removes every star that falls into the given Timestamp. */
  unstarTimestamp: (landscapeToken: string, timestamp: TimestampRef) => void;
  /** Removes exactly the star that starts at the given time. */
  unstarTimestampStar: (landscapeToken: string, commitId: string, fromUnixNano: string) => void;
  setTimestampNote: (landscapeToken: string, timestamp: TimestampRef, note: string) => void;
}

function isSameCommit(star: StarredCommit, repoName: string, commitHash: string) {
  return star.repoName === repoName && star.commitHash === commitHash;
}

/**
 * The bucket size of the runtime timeline can change, so a star matches the loaded Timestamp
 * whose time range contains the start of the starred Timestamp.
 */
export function isStarInTimestamp(
  star: StarredTimestamp,
  commitId: string,
  timestamp: { fromUnixNano: bigint; toUnixNano: bigint }
): boolean {
  if (star.commitId !== commitId) {
    return false;
  }
  const starFrom = BigInt(star.fromUnixNano);
  const to = timestamp.toUnixNano > timestamp.fromUnixNano ? timestamp.toUnixNano : timestamp.fromUnixNano + 1n;
  return starFrom >= timestamp.fromUnixNano && starFrom < to;
}

export function findTimestampStar(
  stars: LandscapeStars,
  commitId: string,
  timestamp: { fromUnixNano: bigint; toUnixNano: bigint }
): StarredTimestamp | undefined {
  return stars.timestamps.find((star) => isStarInTimestamp(star, commitId, timestamp));
}

export function findCommitStar(stars: LandscapeStars, repoName: string, commitHash: string): StarredCommit | undefined {
  return stars.commits.find((star) => isSameCommit(star, repoName, commitHash));
}

/** The loaded Timestamp that a star falls into, if the runtime timeline has one. */
export function findTimestampForStar(star: StarredTimestamp, timestamps: Timestamp[]): Timestamp | undefined {
  return timestamps.find((timestamp) => isStarInTimestamp(star, star.commitId, timestamp));
}

function updateLandscape(
  landscapes: Record<string, LandscapeStars>,
  landscapeToken: string,
  update: (stars: LandscapeStars) => LandscapeStars
): Record<string, LandscapeStars> {
  const current = landscapes[landscapeToken] ?? EMPTY_LANDSCAPE_STARS;
  const next = update(current);
  if (next === current) {
    return landscapes;
  }
  const result = { ...landscapes };
  if (next.commits.length === 0 && next.timestamps.length === 0) {
    delete result[landscapeToken];
  } else {
    result[landscapeToken] = next;
  }
  return result;
}

export const useStarredPointsStore = create<StarredPointsState>()(
  persist(
    (set) => ({
      landscapes: {},

      starCommit: (landscapeToken, commit, note = '') =>
        set((state) => ({
          landscapes: updateLandscape(state.landscapes, landscapeToken, (stars) => {
            if (findCommitStar(stars, commit.repoName, commit.commitHash)) {
              return stars;
            }
            return {
              ...stars,
              commits: [...stars.commits, { ...commit, note: note.trim(), starredAt: Date.now() }],
            };
          }),
        })),

      unstarCommit: (landscapeToken, repoName, commitHash) =>
        set((state) => ({
          landscapes: updateLandscape(state.landscapes, landscapeToken, (stars) => {
            const commits = stars.commits.filter((star) => !isSameCommit(star, repoName, commitHash));
            return commits.length === stars.commits.length ? stars : { ...stars, commits };
          }),
        })),

      setCommitNote: (landscapeToken, repoName, commitHash, note) =>
        set((state) => ({
          landscapes: updateLandscape(state.landscapes, landscapeToken, (stars) => {
            if (!findCommitStar(stars, repoName, commitHash)) {
              return stars;
            }
            return {
              ...stars,
              commits: stars.commits.map((star) =>
                isSameCommit(star, repoName, commitHash) ? { ...star, note: note.trim() } : star
              ),
            };
          }),
        })),

      starTimestamp: (landscapeToken, timestamp, note = '') =>
        set((state) => ({
          landscapes: updateLandscape(state.landscapes, landscapeToken, (stars) => {
            if (findTimestampStar(stars, timestamp.commitId, timestamp)) {
              return stars;
            }
            return {
              ...stars,
              timestamps: [
                ...stars.timestamps,
                {
                  commitId: timestamp.commitId,
                  fromUnixNano: timestamp.fromUnixNano.toString(),
                  toUnixNano: timestamp.toUnixNano.toString(),
                  note: note.trim(),
                  starredAt: Date.now(),
                },
              ],
            };
          }),
        })),

      unstarTimestamp: (landscapeToken, timestamp) =>
        set((state) => ({
          landscapes: updateLandscape(state.landscapes, landscapeToken, (stars) => {
            const timestamps = stars.timestamps.filter(
              (star) => !isStarInTimestamp(star, timestamp.commitId, timestamp)
            );
            return timestamps.length === stars.timestamps.length ? stars : { ...stars, timestamps };
          }),
        })),

      unstarTimestampStar: (landscapeToken, commitId, fromUnixNano) =>
        set((state) => ({
          landscapes: updateLandscape(state.landscapes, landscapeToken, (stars) => {
            const timestamps = stars.timestamps.filter(
              (star) => !(star.commitId === commitId && star.fromUnixNano === fromUnixNano)
            );
            return timestamps.length === stars.timestamps.length ? stars : { ...stars, timestamps };
          }),
        })),

      setTimestampNote: (landscapeToken, timestamp, note) =>
        set((state) => ({
          landscapes: updateLandscape(state.landscapes, landscapeToken, (stars) => {
            const target = findTimestampStar(stars, timestamp.commitId, timestamp);
            if (!target) {
              return stars;
            }
            return {
              ...stars,
              timestamps: stars.timestamps.map((star) => (star === target ? { ...star, note: note.trim() } : star)),
            };
          }),
        })),
    }),
    {
      name: 'ExplorVizStarredPoints',
      version: 1,
      partialize: (state) => ({ landscapes: state.landscapes }),
    }
  )
);

/** Token of the open Landscape, or '' if none is open. */
export function getCurrentLandscapeTokenValue(): string {
  return useLandscapeTokenStore.getState().token?.value ?? '';
}

export function getCurrentLandscapeStars(): LandscapeStars {
  return useStarredPointsStore.getState().landscapes[getCurrentLandscapeTokenValue()] ?? EMPTY_LANDSCAPE_STARS;
}

/** Stars of the open Landscape. */
export function useLandscapeStars(): LandscapeStars {
  const token = useLandscapeTokenStore((state) => state.token?.value ?? '');
  return useStarredPointsStore((state) => state.landscapes[token] ?? EMPTY_LANDSCAPE_STARS);
}
