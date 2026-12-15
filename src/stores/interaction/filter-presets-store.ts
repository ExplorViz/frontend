import { useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import {
  FilterPreset,
  FilterSettings,
  mergeFilterPresets,
  normalizePresetName,
  parseFilterPresets,
  renameFilterPreset,
  serializeFilterSettings,
  upsertFilterPreset,
} from 'explorviz-frontend/src/utils/filter/filter-presets';
import { create } from 'zustand';
import { createJSONStorage, persist, StateStorage } from 'zustand/middleware';

/**
 * Filter Presets are a person's own state (ADR 0003), like Stars: kept in the
 * browser per Landscape, never shared with a Room.
 */

const EMPTY_PRESETS: readonly FilterPreset[] = [];

interface FilterPresetsState {
  landscapes: Record<string, readonly FilterPreset[]>;
  /** Saves the settings under the name, replacing a preset with that name. */
  savePreset: (landscapeToken: string, name: string, settings: FilterSettings) => void;
  /** Renames a preset; does nothing if the new name is empty or taken. */
  renamePreset: (landscapeToken: string, from: string, to: string) => void;
  deletePreset: (landscapeToken: string, name: string) => void;
  /** Adds the presets, replacing those with the same name. */
  importPresets: (landscapeToken: string, presets: readonly FilterPreset[]) => void;
}

function updateLandscape(
  landscapes: Record<string, readonly FilterPreset[]>,
  landscapeToken: string,
  update: (presets: readonly FilterPreset[]) => readonly FilterPreset[]
): Record<string, readonly FilterPreset[]> {
  const current = landscapes[landscapeToken] ?? EMPTY_PRESETS;
  const next = update(current);
  if (next === current) return landscapes;
  const result = { ...landscapes };
  if (next.length === 0) {
    delete result[landscapeToken];
  } else {
    result[landscapeToken] = next;
  }
  return result;
}

/** localStorage that never throws: it may be unavailable or full (e.g. in private windows). */
const safeLocalStorage: StateStorage = {
  getItem: (name) => {
    try {
      return localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      localStorage.setItem(name, value);
    } catch (error) {
      console.warn('Could not save the filter presets:', error);
    }
  },
  removeItem: (name) => {
    try {
      localStorage.removeItem(name);
    } catch {
      // Nothing to do
    }
  },
};

/** The presets by Landscape from stored JSON of any version; invalid entries are left out. */
export function parsePersistedPresets(value: unknown): Record<string, readonly FilterPreset[]> {
  if (typeof value !== 'object' || value === null) return {};
  const landscapes = (value as { landscapes?: unknown }).landscapes;
  if (typeof landscapes !== 'object' || landscapes === null || Array.isArray(landscapes)) return {};
  const result: Record<string, readonly FilterPreset[]> = {};
  for (const [token, presets] of Object.entries(landscapes)) {
    const parsed = parseFilterPresets(presets);
    if (parsed.length > 0) result[token] = parsed;
  }
  return result;
}

export const useFilterPresetsStore = create<FilterPresetsState>()(
  persist(
    (set) => ({
      landscapes: {},

      savePreset: (landscapeToken, name, settings) => {
        const normalized = normalizePresetName(name);
        if (normalized === '') return;
        set((state) => ({
          landscapes: updateLandscape(state.landscapes, landscapeToken, (presets) =>
            upsertFilterPreset(presets, {
              name: normalized,
              settings: serializeFilterSettings(settings),
              savedAt: Date.now(),
            })
          ),
        }));
      },

      renamePreset: (landscapeToken, from, to) =>
        set((state) => ({
          landscapes: updateLandscape(state.landscapes, landscapeToken, (presets) =>
            renameFilterPreset(presets, from, to)
          ),
        })),

      deletePreset: (landscapeToken, name) =>
        set((state) => ({
          landscapes: updateLandscape(state.landscapes, landscapeToken, (presets) =>
            presets.some((preset) => preset.name === name) ? presets.filter((preset) => preset.name !== name) : presets
          ),
        })),

      importPresets: (landscapeToken, imported) =>
        set((state) => ({
          landscapes: updateLandscape(state.landscapes, landscapeToken, (presets) =>
            imported.length === 0 ? presets : mergeFilterPresets(presets, imported)
          ),
        })),
    }),
    {
      name: 'ExplorVizFilterPresets',
      version: 1,
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state) => ({ landscapes: state.landscapes }),
      // Stored presets may come from any version: keep what is still valid.
      migrate: (persisted) => ({ landscapes: parsePersistedPresets(persisted) }),
      merge: (persisted, current) => ({ ...current, landscapes: parsePersistedPresets(persisted) }),
    }
  )
);

/** Filter Presets of the open Landscape. */
export function useLandscapeFilterPresets(): readonly FilterPreset[] {
  const token = useLandscapeTokenStore((state) => state.token?.value ?? '');
  return useFilterPresetsStore((state) => state.landscapes[token] ?? EMPTY_PRESETS);
}
