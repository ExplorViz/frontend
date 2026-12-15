import { useEffect, useState } from 'react';

import { PlusIcon, TrashIcon, UploadIcon } from '@primer/octicons-react';

import GroupToggle from 'explorviz-frontend/src/components/right-panel/settings/group-toggle';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { DEFAULT_PRESET_NAME, useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { changeMetricSettings } from 'explorviz-frontend/src/settings/release-metrics';
import { useShallow } from 'zustand/react/shallow';

/** Name under which the presets card is folded, like a settings group */
export const PRESETS_GROUP = 'Presets';

export default function SettingPresets({
  collapsed = false,
  onToggleCollapsed,
}: {
  collapsed?: boolean;
  /** Without it, the presets cannot be folded */
  onToggleCollapsed?: () => void;
}) {
  const showSuccessToastMessage = useToastHandlerStore((state) => state.showSuccessToastMessage);
  const showErrorToastMessage = useToastHandlerStore((state) => state.showErrorToastMessage);

  const {
    presets,
    selectedPreset,
    addPreset,
    savePreset,
    loadPreset,
    removePreset,
    renamePreset,
    listPresets,
    setSelectedPreset,
  } = useUserSettingsStore(
    useShallow((state) => ({
      presets: state.presets,
      selectedPreset: state.selectedPreset,
      addPreset: state.addPreset,
      savePreset: state.savePreset,
      loadPreset: state.loadPreset,
      removePreset: state.removePreset,
      renamePreset: state.renamePreset,
      listPresets: state.listPresets,
      setSelectedPreset: state.setSelectedPreset,
    }))
  );

  // ----- Preset UI state & handlers -----
  const [newPresetName, setNewPresetName] = useState<string>('');
  const [renameTo, setRenameTo] = useState<string>('');

  const isDefaultSelected = selectedPreset === DEFAULT_PRESET_NAME;

  // Keep selectedPreset in sync with available presets - pick first if none selected (UI only, no auto-load)
  useEffect(() => {
    if (isDefaultSelected) return;
    const names = listPresets();
    if (names.length === 0) {
      if (selectedPreset) {
        setSelectedPreset(null);
      }
    } else if (!selectedPreset || !names.includes(selectedPreset)) {
      // Only update the selected preset in the store, don't load it
      setSelectedPreset(names[0]);
    }
  }, [JSON.stringify(presets), selectedPreset, isDefaultSelected, listPresets, setSelectedPreset]);

  const handlePresetSelection = (presetName: string | null) => {
    setSelectedPreset(presetName);

    if (!presetName) {
      showErrorToastMessage('No preset selected to load');
      return;
    }
    let ok = false;
    // Metrics that the preset disables are no longer used anywhere
    changeMetricSettings(() => {
      ok = loadPreset(presetName);
    });
    if (ok) {
      showSuccessToastMessage(`Preset "${presetName}" loaded`);
    } else {
      showErrorToastMessage(`Failed to load preset "${presetName}"`);
    }
  };

  const handleSaveAsPreset = () => {
    const name = newPresetName?.trim();
    if (!name) {
      showErrorToastMessage('Enter a preset name to save as');
      return;
    }
    if (name === DEFAULT_PRESET_NAME) {
      showErrorToastMessage(`"${DEFAULT_PRESET_NAME}" is built in. Choose a different name.`);
      return;
    }
    const ok = addPreset(name, false);
    if (ok) {
      showSuccessToastMessage(`Preset "${name}" created`);
      setNewPresetName('');
      setSelectedPreset(name);
      // The preset holds the current settings, so there is nothing to load
    } else {
      showErrorToastMessage(`Preset "${name}" already exists. Use Save to overwrite or choose a different name.`);
    }
  };

  const handleSavePreset = () => {
    // overwrite current selection or use newPresetName if provided
    const nameToSave = (selectedPreset && selectedPreset) || newPresetName.trim();
    if (!nameToSave) {
      showErrorToastMessage('Select a preset or enter a name to save');
      return;
    }
    const ok = savePreset(nameToSave);
    if (ok) {
      showSuccessToastMessage(`Preset "${nameToSave}" saved`);
      setSelectedPreset(nameToSave);
      setNewPresetName('');
    } else {
      showErrorToastMessage(`Failed to save preset "${nameToSave}"`);
    }
  };

  const handleDeletePreset = () => {
    if (!selectedPreset) {
      showErrorToastMessage('No preset selected to delete');
      return;
    }
    if (!confirm(`Delete preset "${selectedPreset}"? This cannot be undone.`)) {
      return;
    }
    const ok = removePreset(selectedPreset);
    if (ok) {
      showSuccessToastMessage(`Preset "${selectedPreset}" deleted`);
      // selectedPreset is cleared in the store by removePreset
    } else {
      showErrorToastMessage(`Failed to delete preset "${selectedPreset}"`);
    }
  };

  const handleRenamePreset = () => {
    if (!selectedPreset) {
      showErrorToastMessage('No preset selected to rename');
      return;
    }
    const newName = renameTo?.trim();
    if (!newName) {
      showErrorToastMessage('Enter a new name to rename the preset');
      return;
    }
    const ok = renamePreset(selectedPreset, newName, false);
    if (ok) {
      showSuccessToastMessage(`Preset "${selectedPreset}" renamed to "${newName}"`);
      // selectedPreset is updated in the store by renamePreset
      setRenameTo('');
    } else {
      showErrorToastMessage(`Failed to rename preset to "${newName}". A preset with that name might already exist.`);
    }
  };

  return (
    <section className="eviz-card" aria-labelledby="settings-group-presets-title">
      <header className="eviz-card-header">
        <h6 className="eviz-card-title" id="settings-group-presets-title">
          {onToggleCollapsed ? (
            <GroupToggle
              title={PRESETS_GROUP}
              collapsed={collapsed}
              bodyId="settings-group-presets-body"
              onToggle={onToggleCollapsed}
            />
          ) : (
            PRESETS_GROUP
          )}
        </h6>
      </header>
      {!collapsed && (
        <div className="eviz-card-body" id="settings-group-presets-body">
          <div className="eviz-row eviz-row-start">
            <select
              className="eviz-select grow"
              aria-label="Preset"
              value={selectedPreset || ''}
              onChange={(e) => {
                handlePresetSelection(e.target.value || null);
              }}
            >
              <option value="">— Select preset —</option>
              <option value={DEFAULT_PRESET_NAME}>{DEFAULT_PRESET_NAME}</option>
              {listPresets().map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="eviz-icon-button"
              onClick={handleSavePreset}
              title={
                isDefaultSelected
                  ? 'The default settings cannot be changed'
                  : 'Save current settings into selected preset (or into name field)'
              }
              aria-label="Update preset"
              disabled={isDefaultSelected}
            >
              <UploadIcon size={14} />
            </button>
            <button
              type="button"
              className="eviz-icon-button danger"
              onClick={handleDeletePreset}
              title="Delete selected preset"
              aria-label="Delete preset"
              disabled={!selectedPreset || isDefaultSelected}
            >
              <TrashIcon size={14} />
            </button>
          </div>

          <div className="eviz-row eviz-row-start">
            <input
              className="eviz-input grow"
              aria-label="New name for the selected preset"
              placeholder={
                isDefaultSelected
                  ? 'The default settings cannot be renamed'
                  : selectedPreset
                    ? `Rename "${selectedPreset}" to…`
                    : 'Select preset to rename'
              }
              value={renameTo}
              disabled={!selectedPreset || isDefaultSelected}
              onChange={(e) => setRenameTo(e.target.value)}
            />
            <button
              type="button"
              className="eviz-button secondary"
              onClick={handleRenamePreset}
              disabled={!selectedPreset || isDefaultSelected || !renameTo.trim()}
              title="Rename selected preset"
            >
              Rename
            </button>
          </div>

          <div className="eviz-row eviz-row-start">
            <input
              className="eviz-input grow"
              aria-label="Name of the new preset"
              placeholder="New preset name…"
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveAsPreset();
              }}
            />
            <button
              type="button"
              className="eviz-button primary"
              onClick={handleSaveAsPreset}
              disabled={!newPresetName.trim()}
              title="Save current settings as a new preset"
            >
              <PlusIcon size={14} />
              Save
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
