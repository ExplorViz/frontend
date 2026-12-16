import { FoldIcon, UnfoldIcon } from '@primer/octicons-react';
import { saveCityScreenshot } from 'explorviz-frontend/src/utils/city-image/capture';
import { useEffect, useRef, useState } from 'react';

import ColorPicker from 'explorviz-frontend/src/components/right-panel/settings/color-picker';
import ColorSchemeSelector from 'explorviz-frontend/src/components/right-panel/settings/color-scheme-selector';
import GroupToggle from 'explorviz-frontend/src/components/right-panel/settings/group-toggle';
import SettingPresets, { PRESETS_GROUP } from 'explorviz-frontend/src/components/right-panel/settings/setting-presets';
import ButtonSetting from 'explorviz-frontend/src/components/right-panel/settings/button-setting';
import FlagSetting from 'explorviz-frontend/src/components/right-panel/settings/flag-setting';
import RangeSetting from 'explorviz-frontend/src/components/right-panel/settings/range-setting';
import ResetButton from 'explorviz-frontend/src/components/right-panel/settings/reset-button';
import SelectSetting from 'explorviz-frontend/src/components/right-panel/settings/select-setting';
import { useLocalUserStore } from 'explorviz-frontend/src/stores/collaboration/local-user';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { requestLayoutRecompute, useLayoutDecidedByHost } from 'explorviz-frontend/src/collaboration/layout';
import { deleteTraceData } from 'explorviz-frontend/src/utils/landscape/landscape-requests';
import { isLayoutSetting } from 'explorviz-frontend/src/settings/layout-settings';
import { ColorSchemeId } from 'explorviz-frontend/src/settings/color-schemes';
import { changeMetricSettings } from 'explorviz-frontend/src/settings/release-metrics';
import {
  isButtonSetting,
  isColorSetting,
  isFlagSetting,
  isRangeSetting,
  isSelectSetting,
  RangeSetting as RangeSettingSchema,
  isSettingDependencyMet,
  SettingGroup,
  SettingLevel,
  VisualizationSettingId,
  VisualizationSettings,
} from 'explorviz-frontend/src/settings/settings-schemas';
import { useShallow } from 'zustand/react/shallow';

interface SettingsProps {
  enterFullscreen(): void;
  setGamepadSupport(support: boolean): void;
}

// Groups start collapsed, so the expanded ones are remembered
const EXPANDED_GROUPS_STORAGE_KEY = 'settingsExpandedGroups';

function loadExpandedGroups(): Set<string> {
  try {
    const stored = JSON.parse(localStorage.getItem(EXPANDED_GROUPS_STORAGE_KEY) ?? '[]');
    return new Set(Array.isArray(stored) ? stored : []);
  } catch {
    return new Set();
  }
}

function saveExpandedGroups(groups: Set<string>) {
  try {
    localStorage.setItem(EXPANDED_GROUPS_STORAGE_KEY, JSON.stringify([...groups]));
  } catch {
    // Without storage, the groups are only remembered for this session
  }
}

const sectionIdOf = (groupId: string) => `settings-group-${groupId.toLowerCase().replace(/\s+/g, '-')}`;

const camelCaseToLabel = (name: string) => {
  name = name.replace(/[A-Z]/g, (upperCaseLetter) => ` ${upperCaseLetter}`);
  return name.charAt(0).toUpperCase() + name.slice(1);
};

/** Whether every word of the query occurs in one of the texts */
function matchesQuery(queryWords: string[], ...texts: string[]) {
  const searchable = texts.join(' ').toLowerCase();
  return queryWords.every((word) => searchable.includes(word));
}

export default function Settings({ enterFullscreen, setGamepadSupport }: SettingsProps) {
  const stickyNavRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [expandedGroups, setExpandedGroups] = useState(loadExpandedGroups);
  const [activeGroup, setActiveGroup] = useState('');
  const visualizationSettings = useUserSettingsStore((state) => state.visualizationSettings);
  const updateSetting = useUserSettingsStore((state) => state.updateSetting);
  const showSuccessToastMessage = useToastHandlerStore((state) => state.showSuccessToastMessage);
  const showErrorToastMessage = useToastHandlerStore((state) => state.showErrorToastMessage);
  const minimapCamera = useLocalUserStore((state) => state.minimapCamera);
  const layoutDecidedByHost = useLayoutDecidedByHost();

  const { applyDefaultSettings, applyDefaultSettingsForGroup, setColorScheme } = useUserSettingsStore(
    useShallow((state) => ({
      applyDefaultSettings: state.applyDefaultSettings,
      applyDefaultSettingsForGroup: state.applyDefaultSettingsForGroup,
      setColorScheme: state.setColorScheme,
    }))
  );

  const queryWords = query.toLowerCase().split(/\s+/).filter(Boolean);
  const isSearching = queryWords.length > 0;

  const filteredSettingsByGroup = (() => {
    // Building Config settings live in their own panel (entity config), not here
    const settingGroupToSettingIds: Record<Exclude<SettingGroup, 'Building Config'>, VisualizationSettingId[]> = {
      Camera: [],
      Colors: [],
      Communication: [],
      Controls: [],
      Effects: [],
      Geometries: [],
      'Immersive Building View': [],
      Label: [],
      Layout: [],
      Magnifier: [],
      Metrics: [],
      Minimap: [],
      'Semantic Zoom': [],
      'Virtual Reality': [],
      Debugging: [],
    };

    let settingId: keyof VisualizationSettings;

    for (settingId in visualizationSettings) {
      const setting = visualizationSettings[settingId];
      // Filter settings level
      if (setting.level <= (visualizationSettings.showExtendedSettings.value as unknown as SettingLevel)) {
        // Check if dependency condition is met
        if (isSettingDependencyMet(setting.dependsOn, visualizationSettings)) {
          if (setting.group === 'Building Config') {
            continue;
          }
          if (
            !matchesQuery(
              queryWords,
              setting.group,
              setting.displayName,
              camelCaseToLabel(setting.displayName),
              setting.description
            )
          ) {
            continue;
          }
          settingGroupToSettingIds[setting.group].push(settingId);
        }
      }
    }

    return settingGroupToSettingIds;
  })();

  const cleanArray = (
    targets: Array<RangeSettingSchema>,
    inverse: boolean = false,
    alreadyReversed: boolean = false
  ) => {
    if (!inverse) {
      targets.reduce((prev, now, index) => {
        if (prev.value > now.value) {
          targets[index - 1].value = now.value - 1;
          cleanArray(targets, inverse, false);
        }
        return now;
      }, targets[0]);
    } else {
      if (!alreadyReversed) targets.reverse();
      targets.reduce((prev, now, index) => {
        if (prev.value < now.value) {
          targets[index - 1].value = now.value + 1;
          cleanArray(targets, inverse, true);
        }
        return now;
      }, targets[0]);

      // Reverse order back to normal
      if (!alreadyReversed) targets.reverse();
    }
  };

  const updateRangeSetting = (name: VisualizationSettingId, value: number) => {
    const settingId = name as VisualizationSettingId;
    try {
      updateSetting(settingId, value);
    } catch (e: any) {
      showErrorToastMessage(e.message);
    }
  };

  const updateSelectSetting = (settingId: VisualizationSettingId, value: unknown) => {
    try {
      updateSetting(settingId, value);
    } catch (e: any) {
      showErrorToastMessage(e.message);
    }
  };

  const updateButtonSetting = (settingId: VisualizationSettingId) => {
    switch (settingId) {
      case 'screenshot':
        saveCityScreenshot().catch((e: unknown) =>
          showErrorToastMessage(e instanceof Error ? e.message : String(e), 'Screenshot not saved')
        );
        break;
      case 'fullscreen':
        if (enterFullscreen) {
          enterFullscreen();
        }
        break;
      case 'recomputeLayout':
        requestLayoutRecompute();
        break;
      case 'resetToDefaults':
        resetSettingsAndUpdate();
        showSuccessToastMessage('Settings reset');
        break;
      case 'clearTraceData':
        if (
          confirm(
            'Clear Trace Data: This will permanently delete all trace and span data for the current landscape token (structure, traces, and timestamps). This action cannot be undone!\n\nAfter deletion, the page will reload. New data will appear once your application sends new spans. Continue?'
          )
        ) {
          deleteTraceData()
            .then(() => {
              showSuccessToastMessage('Trace data cleared. Reloading page... New data will appear when spans arrive.');
              // Reload the page after a short delay to allow the toast to be seen
              // This ensures the frontend fetches fresh timestamps after deletion
              setTimeout(() => {
                window.location.reload();
              }, 2000);
            })
            .catch((error) => {
              showErrorToastMessage(`Failed to clear trace data: ${error.message}`);
            });
        }
        break;
      default:
        break;
    }
  };

  const updateFlagSetting = (settingId: VisualizationSettingId, value?: boolean) => {
    try {
      changeMetricSettings(() => updateSetting(settingId, value));
    } catch (e: any) {
      showErrorToastMessage(e.message);
    }
    if (value === undefined) return;

    if (settingId.startsWith('layer')) {
      const layerNumber = parseInt(settingId.slice(5), 10); // Extract the layer number from settingId
      if (!isNaN(layerNumber)) {
        // Ensure it's a valid number
        if (value) {
          minimapCamera.layers.enable(layerNumber);
        } else {
          minimapCamera.layers.disable(layerNumber);
        }
      }
    } else {
      switch (settingId) {
        case 'enableGamepadControls':
          setGamepadSupport(value);
          break;
        default:
          break;
      }
    }

    switch (settingId) {
      case 'enableGamepadControls':
        setGamepadSupport(value);
        break;
      default:
        break;
    }
  };

  const applyColorScheme = (colorScheme: ColorSchemeId) => {
    setColorScheme(colorScheme);
  };

  const resetGroup = (groupId: string) => {
    changeMetricSettings(() => applyDefaultSettingsForGroup(groupId));
  };

  const resetSettingsAndUpdate = async () => {
    changeMetricSettings(() => applyDefaultSettings(true));
  };

  // Walk up the DOM until we find an ancestor that actually scrolls.
  // We avoid Element.scrollIntoView because it scrolls every scrollable
  // ancestor up to the document, which can scroll outer layout containers
  // that are only marginally scrollable (e.g. due to Bootstrap gutter
  // margins on .row, or layout shifts when the bottom bar is open). That
  // manifests as a strip of whitespace at the bottom of the page after
  // clicking a Quick Navigation link.
  const findScrollParent = (element: HTMLElement): HTMLElement => {
    let current: HTMLElement | null = element.parentElement;
    while (current && current !== document.body) {
      const style = window.getComputedStyle(current);
      const overflowY = style.overflowY;
      const isScrollable =
        (overflowY === 'auto' || overflowY === 'scroll') && current.scrollHeight > current.clientHeight;
      if (isScrollable) {
        return current;
      }
      current = current.parentElement;
    }
    return (document.scrollingElement ?? document.documentElement) as HTMLElement;
  };

  const scrollToSection = (groupId: string) => {
    setActiveGroup(groupId);
    const htmlSettingGroup = document.getElementById(sectionIdOf(groupId));
    if (!htmlSettingGroup) return;

    const navHeight = stickyNavRef.current ? stickyNavRef.current.offsetHeight : 0;

    const scrollParent = findScrollParent(htmlSettingGroup);
    const parentRect = scrollParent.getBoundingClientRect();
    const targetRect = htmlSettingGroup.getBoundingClientRect();
    const targetTop = targetRect.top - parentRect.top + scrollParent.scrollTop - navHeight;

    scrollParent.scrollTo({
      top: targetTop,
      behavior: 'smooth',
    });
  };

  const setGroupCollapsed = (groupIds: string[], collapsed: boolean) => {
    setExpandedGroups((previous) => {
      const next = new Set(previous);
      groupIds.forEach((groupId) => (collapsed ? next.delete(groupId) : next.add(groupId)));
      saveExpandedGroups(next);
      return next;
    });
  };

  // Get available setting groups for navigation
  const availableGroups = Object.entries(filteredSettingsByGroup)
    .filter(([, settingIdArray]) => settingIdArray.length > 0)
    .map(([groupId]) => groupId);

  // While searching, every matching group is shown expanded
  const isCollapsed = (groupId: string) => !isSearching && !expandedGroups.has(groupId);
  // The presets are hidden while searching, so they only fold along with the groups otherwise
  const foldableGroups = isSearching ? availableGroups : [PRESETS_GROUP, ...availableGroups];
  const allCollapsed = foldableGroups.every(isCollapsed);

  const jumpToGroup = (groupId: string) => {
    if (isCollapsed(groupId)) {
      setGroupCollapsed([groupId], false);
    }
    // Wait for an expanded group to render before measuring where it is
    requestAnimationFrame(() => scrollToSection(groupId));
  };

  // Track which group is at the top of the scroll area for the group selector
  const availableGroupsKey = availableGroups.join('|');
  useEffect(() => {
    let frame = 0;
    const updateActiveGroup = (scrollArea?: Element) => {
      const nav = stickyNavRef.current;
      if (!nav || availableGroups.length === 0) return;
      const navBottom = nav.getBoundingClientRect().bottom;
      // At the end of the scroll area, the last groups can never reach the top
      if (scrollArea && scrollArea.scrollTop + scrollArea.clientHeight >= scrollArea.scrollHeight - 2) {
        setActiveGroup(availableGroups[availableGroups.length - 1]);
        return;
      }
      let current = availableGroups[0];
      for (const groupId of availableGroups) {
        const section = document.getElementById(sectionIdOf(groupId));
        if (section && section.getBoundingClientRect().top <= navBottom + 8) {
          current = groupId;
        }
      }
      setActiveGroup(current);
    };
    const onScroll = (event: Event) => {
      const scrollArea = event.target;
      // Only scrolling of an area that contains the settings moves the groups
      if (!(scrollArea instanceof Element) || !scrollArea.contains(stickyNavRef.current)) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => updateActiveGroup(scrollArea));
    };
    updateActiveGroup();
    document.addEventListener('scroll', onScroll, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('scroll', onScroll, true);
    };
    // The groups are compared by their ids, not the array identity
  }, [availableGroupsKey]);

  const groupedSettings = availableGroups.map((groupId) => {
    const settingIdArray = filteredSettingsByGroup[groupId as keyof typeof filteredSettingsByGroup];
    const sectionId = sectionIdOf(groupId);
    const collapsed = isCollapsed(groupId);
    // Notes and extra controls of a group only show when the group itself is wanted
    const showGroupExtras = !isSearching || matchesQuery(queryWords, groupId);
    return (
      <section key={groupId} id={sectionId} className="eviz-card" aria-labelledby={`${sectionId}-title`}>
        <header className="eviz-card-header">
          <h6 className="eviz-card-title" id={`${sectionId}-title`}>
            <GroupToggle
              title={groupId}
              collapsed={collapsed}
              bodyId={`${sectionId}-body`}
              disabled={isSearching}
              onToggle={() => setGroupCollapsed([groupId], !collapsed)}
            />
          </h6>
          <ResetButton onClick={resetGroup} args={groupId} label={`Reset ${groupId} to defaults`} />
        </header>

        {!collapsed && (
          <div className="eviz-card-body" id={`${sectionId}-body`}>
            {showGroupExtras && groupId === 'Colors' && (
              <ColorSchemeSelector colorSchemes={colorSchemes} applyColorScheme={applyColorScheme} />
            )}
            {showGroupExtras && groupId === 'Metrics' && (
              <p className="text-muted small mb-2">
                Only enabled metrics are shown in the commit chart, heatmap, filters, popups and Building Config.
              </p>
            )}
            {groupId === 'Layout' && layoutDecidedByHost && (
              <p className="text-muted small mb-2">In this room, the Host decides the layout.</p>
            )}
            {settingIdArray.map((settingId) => {
              const control = renderSetting(settingId);
              // In a Room the Host decides the layout for everyone
              if (control && layoutDecidedByHost && (isLayoutSetting(settingId) || settingId === 'recomputeLayout')) {
                return (
                  <fieldset key={settingId} disabled title="The Host decides the layout in this room">
                    {control}
                  </fieldset>
                );
              }
              return control;
            })}
          </div>
        )}
      </section>
    );
  });

  function renderSetting(settingId: VisualizationSettingId) {
    const setting = visualizationSettings[settingId];
    if (isFlagSetting(setting)) {
      return <FlagSetting key={settingId} settingId={settingId} onChange={updateFlagSetting} />;
    } else if (isRangeSetting(setting)) {
      return <RangeSetting key={settingId} settingId={settingId} onChange={updateRangeSetting} />;
    } else if (isColorSetting(setting)) {
      return (
        <ColorPicker
          key={settingId}
          label={camelCaseToLabel(setting.displayName)}
          value={setting.value}
          onChange={(v) => updateSetting(settingId, v)}
        />
      );
    } else if (isButtonSetting(setting)) {
      return <ButtonSetting key={settingId} setting={setting} settingId={settingId} onClick={updateButtonSetting} />;
    } else if (isSelectSetting(setting)) {
      return <SelectSetting key={settingId} settingId={settingId} onChange={updateSelectSetting} />;
    }
    return null;
  }

  return (
    <>
      <nav ref={stickyNavRef} className="settings-nav" aria-label="Settings navigation">
        <input
          type="search"
          className="eviz-input settings-search"
          placeholder="Search settings"
          aria-label="Search settings"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            // A first Escape clears the search, a second one closes the panel
            if (event.key === 'Escape' && query !== '') {
              event.preventDefault();
              setQuery('');
            }
          }}
        />
        {availableGroups.length > 1 && (
          <select
            className="eviz-select"
            aria-label="Jump to group"
            value={activeGroup}
            onChange={(event) => jumpToGroup(event.target.value)}
          >
            {availableGroups.map((groupId) => (
              <option key={groupId} value={groupId}>
                {groupId}
              </option>
            ))}
          </select>
        )}
        {!isSearching && availableGroups.length > 1 && (
          <button
            type="button"
            className="eviz-icon-button"
            title={allCollapsed ? 'Expand all groups' : 'Collapse all groups'}
            aria-label={allCollapsed ? 'Expand all groups' : 'Collapse all groups'}
            onClick={() => setGroupCollapsed(foldableGroups, !allCollapsed)}
          >
            {allCollapsed ? <UnfoldIcon size={16} /> : <FoldIcon size={16} />}
          </button>
        )}
      </nav>
      <div className="eviz-stack">
        {!isSearching && (
          <SettingPresets
            collapsed={isCollapsed(PRESETS_GROUP)}
            onToggleCollapsed={() => setGroupCollapsed([PRESETS_GROUP], !isCollapsed(PRESETS_GROUP))}
          />
        )}
        {groupedSettings}
        {isSearching && availableGroups.length === 0 && (
          <p className="text-muted small text-center">No settings match &ldquo;{query}&rdquo;.</p>
        )}
      </div>
    </>
  );
}

const colorSchemes: { name: string; id: ColorSchemeId }[] = [
  { name: 'Default', id: 'default' },
  { name: 'Classic (Initial)', id: 'classic' },
  { name: 'Desert City', id: 'desert' },
  { name: 'Blue', id: 'blue' },
  { name: 'Dark', id: 'dark' },
];
