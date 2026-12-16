import { DownloadIcon, PencilIcon, TrashIcon, UploadIcon } from '@primer/octicons-react';
import { useRef, useState } from 'react';

import { FilterGroup, FilterLabel } from 'explorviz-frontend/src/components/left-panel/filter/filter-group';
import { useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import {
  applyFilterSettings,
  captureFilterSettings,
} from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import {
  useFilterPresetsStore,
  useLandscapeFilterPresets,
} from 'explorviz-frontend/src/stores/interaction/filter-presets-store';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import {
  exportFilterPresets,
  importFilterPresets,
  normalizePresetName,
  parseFilterSettings,
} from 'explorviz-frontend/src/utils/filter/filter-presets';

/** Whether the name field saves a new preset or renames the chosen one. */
type NameEditing = { kind: 'save' | 'rename'; name: string } | null;

/** Saves the settings of all filters as named Filter Presets of the open Landscape and applies them again. */
export default function FilterPresets() {
  const landscapeToken = useLandscapeTokenStore((state) => state.token?.value ?? '');
  const presets = useLandscapeFilterPresets();
  const { savePreset, renamePreset, deletePreset, importPresets } = useFilterPresetsStore.getState();
  const [chosenName, setChosenName] = useState('');
  const [editing, setEditing] = useState<NameEditing>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const chosen = presets.find((preset) => preset.name === chosenName);
  const hasLandscape = landscapeToken !== '';

  const apply = (name: string) => {
    setChosenName(name);
    const preset = presets.find((candidate) => candidate.name === name);
    const settings = preset && parseFilterSettings(preset.settings);
    if (settings) applyFilterSettings(settings);
  };

  const editedName = editing ? normalizePresetName(editing.name) : '';
  const nameTaken =
    editing?.kind === 'rename' && editedName !== chosenName && presets.some((p) => p.name === editedName);
  const replacesExisting = editing?.kind === 'save' && presets.some((p) => p.name === editedName);

  const confirmName = () => {
    if (!editing || editedName === '' || nameTaken) return;
    if (editing.kind === 'save') {
      savePreset(landscapeToken, editedName, captureFilterSettings());
    } else {
      renamePreset(landscapeToken, chosenName, editedName);
    }
    setChosenName(editedName);
    setEditing(null);
  };

  const exportPresets = () => {
    const link = document.createElement('a');
    link.href = `data:application/json;charset=utf-8,${encodeURIComponent(exportFilterPresets(presets))}`;
    link.download = 'explorviz-filter-presets.json';
    link.click();
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    const toast = useToastHandlerStore.getState();
    try {
      const imported = importFilterPresets(await file.text());
      importPresets(landscapeToken, imported);
      toast.showSuccessToastMessage(`Imported ${imported.length} filter preset${imported.length === 1 ? '' : 's'}.`);
    } catch (error) {
      console.error('Filter presets could not be imported:', error);
      toast.showErrorToastMessage('The file contains no filter presets.');
    }
  };

  return (
    <FilterGroup
      id="presets"
      title="Presets"
      actions={
        <div className="eviz-control">
          <button
            type="button"
            className="eviz-icon-button"
            title="Import presets from a file"
            aria-label="Import presets"
            disabled={!hasLandscape}
            onClick={() => fileInputRef.current?.click()}
          >
            <UploadIcon size={14} />
          </button>
          <button
            type="button"
            className="eviz-icon-button"
            title="Export the presets to a file"
            aria-label="Export presets"
            disabled={presets.length === 0}
            onClick={exportPresets}
          >
            <DownloadIcon size={14} />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(event) => {
              void importFile(event.currentTarget.files?.[0]);
              event.currentTarget.value = '';
            }}
          />
        </div>
      }
    >
      <div className="eviz-row">
        <FilterLabel
          name="Preset"
          htmlFor="filter-preset"
          description="Saved combinations of all filter settings of this Landscape. Choosing one applies it."
        />
        <div className="eviz-control">
          <select
            id="filter-preset"
            className="eviz-select"
            value={chosen ? chosenName : ''}
            disabled={presets.length === 0}
            onChange={(event) => apply(event.target.value)}
          >
            <option value="" disabled>
              {presets.length === 0 ? 'No presets' : 'Choose…'}
            </option>
            {presets.map((preset) => (
              <option key={preset.name} value={preset.name}>
                {preset.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="eviz-icon-button"
            title="Rename the preset"
            aria-label="Rename preset"
            disabled={!chosen}
            onClick={() => setEditing({ kind: 'rename', name: chosenName })}
          >
            <PencilIcon size={14} />
          </button>
          <button
            type="button"
            className="eviz-icon-button danger"
            title="Delete the preset"
            aria-label="Delete preset"
            disabled={!chosen}
            onClick={() => {
              deletePreset(landscapeToken, chosenName);
              setChosenName('');
              setEditing(null);
            }}
          >
            <TrashIcon size={14} />
          </button>
        </div>
      </div>

      {editing ? (
        <form
          className="eviz-row eviz-row-start"
          onSubmit={(event) => {
            event.preventDefault();
            confirmName();
          }}
        >
          <input
            className="eviz-input"
            aria-label={editing.kind === 'save' ? 'Preset name' : 'New preset name'}
            placeholder="Preset name"
            value={editing.name}
            maxLength={80}
            autoFocus
            onChange={(event) => setEditing({ ...editing, name: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                // Only cancel the edit, don't also close the panel
                event.preventDefault();
                setEditing(null);
              }
            }}
          />
          <button
            type="submit"
            className="eviz-button primary"
            disabled={editedName === '' || nameTaken}
            title={
              nameTaken
                ? 'Another preset has this name'
                : replacesExisting
                  ? 'Replaces the preset with this name'
                  : undefined
            }
          >
            {editing.kind === 'rename' ? 'Rename' : replacesExisting ? 'Replace' : 'Save'}
          </button>
          <button type="button" className="eviz-button ghost" onClick={() => setEditing(null)}>
            Cancel
          </button>
        </form>
      ) : (
        <div className="eviz-row eviz-row-start">
          <button
            type="button"
            className="eviz-button"
            disabled={!hasLandscape}
            title="Save the current filter settings as a new preset"
            onClick={() => setEditing({ kind: 'save', name: '' })}
          >
            Save as…
          </button>
          <button
            type="button"
            className="eviz-button"
            disabled={!chosen}
            title="Replace the chosen preset by the current filter settings"
            onClick={() => savePreset(landscapeToken, chosenName, captureFilterSettings())}
          >
            Overwrite
          </button>
        </div>
      )}
    </FilterGroup>
  );
}
