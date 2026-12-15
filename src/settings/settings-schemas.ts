export type SettingGroup =
  | 'Building Config'
  | 'Camera'
  | 'Colors'
  | 'Communication'
  | 'Controls'
  | 'Debugging'
  | 'Effects'
  | 'Geometries'
  | 'Immersive Building View'
  | 'Layout'
  | 'Label'
  | 'Magnifier'
  | 'Metrics'
  | 'Minimap'
  | 'Semantic Zoom'
  | 'Virtual Reality';

type CameraSettings = {
  cameraNear: RangeSetting;
  cameraFar: RangeSetting;
  cameraFov: RangeSetting;
  raycastEnabled: FlagSetting;
  raycastFirstHit: FlagSetting;
  raycastNear: RangeSetting;
  raycastFar: RangeSetting;
};
type CameraSettingId = keyof CameraSettings;

export type ColorSettingId =
  | 'backgroundColor'
  | 'buildingColor'
  | 'buildingTextColor'
  | 'communicationArrowColor'
  | 'communicationColor'
  | 'communicationStartColor'
  | 'communicationEndColor'
  | 'districtRootLevelColor'
  | 'districtDeepestLevelColor'
  | 'districtTextColor'
  | 'foundationColor'
  | 'foundationTextColor'
  | 'highlightedEntityColor'
  | 'addedDistrictColor'
  | 'removedDistrictColor'
  | 'unchangedDistrictColor'
  | 'addedBuildingColor'
  | 'modifiedBuildingColor'
  | 'removedBuildingColor'
  | 'unchangedBuildingColor'
  | 'agedBuildingColor'
  | 'k8sDiagramColor';

type ColorSettings = Record<ColorSettingId, ColorSetting>;

export const BUILDING_GEOMETRY_OPTIONS = ['Box', 'Cone', 'Sphere', 'Cylinder'] as const;
export type BuildingGeometryType = (typeof BUILDING_GEOMETRY_OPTIONS)[number];

export const CITY_GEOMETRY_OPTIONS = ['Box', 'Cylinder'] as const;
export type CityGeometryType = (typeof CITY_GEOMETRY_OPTIONS)[number];

type GeometrySettings = {
  buildingGeometry: SelectSetting<BuildingGeometryType>;
};
type GeometrySettingId = keyof GeometrySettings;

export type AppearanceOverride<T> = {
  modelType: Partial<Record<string, T>>;
  language: Partial<Record<string, T>>;
};
export type AppearanceOverrideGroupKey = keyof AppearanceOverride<unknown>;

type ColorOverrideSettings = {
  cityColorOverrides: Setting<AppearanceOverride<string>>;
  districtColorOverrides: Setting<AppearanceOverride<string>>;
  buildingColorOverrides: Setting<AppearanceOverride<string>>;
};
type ColorOverrideSettingsId = keyof ColorOverrideSettings;

type GeometryOverrideSettings = {
  buildingGeometryOverrides: Setting<AppearanceOverride<BuildingGeometryType>>;
  cityGeometryOverrides: Setting<AppearanceOverride<CityGeometryType>>;
};
type GeometryOverrideSettingsId = keyof GeometryOverrideSettings;

type ControlSettings = {
  leftMouseButtonAction: SelectSetting<string>;
  middleMouseButtonAction: SelectSetting<string>;
  mouseWheelAction: SelectSetting<string>;
  rightMouseButtonAction: SelectSetting<string>;
  enableGamepadControls: FlagSetting;
  selectedGamepadIndex: RangeSetting;
};
type ControlSettingId = keyof ControlSettings;

type CommunicationSettingId =
  | 'commThickness'
  | 'commArrowSize'
  | 'commArrowOffset'
  | 'curvyCommHeight'
  | 'beta'
  | 'commCurveHeightDependsOnDistance'
  | 'showHAPTree'
  | 'scatterRadius'
  | 'edgeBundlingStreamline'
  | 'leafPackagesOnly'
  | 'hapClassElevation'
  | 'hapPackageElevation'
  | 'hapApplicationElevation'
  | 'hapUseRelativeElevation'
  | 'edgeBundlingAlgorithm'
  | 'enableEdgeColoring';

type CommunicationSettings = {
  commThickness: RangeSetting;
  commArrowSize: RangeSetting;
  commArrowOffset: RangeSetting;
  curvyCommHeight: RangeSetting;
  commCurveHeightDependsOnDistance: FlagSetting;
  beta: RangeSetting;
  showHAPTree: FlagSetting;
  scatterRadius: RangeSetting;
  edgeBundlingStreamline: FlagSetting;
  leafPackagesOnly: FlagSetting;
  hapClassElevation: RangeSetting;
  hapPackageElevation: RangeSetting;
  hapApplicationElevation: RangeSetting;
  hapUseRelativeElevation: FlagSetting;
  edgeBundlingAlgorithm: SelectSetting<string>;
  enableEdgeColoring: FlagSetting;
};

type DebugSettings = {
  showExtendedSettings: FlagSetting;
  showFpsCounter: FlagSetting;
  showAxesHelper: FlagSetting;
  showLightHelper: FlagSetting;
  entityOpacity: RangeSetting;
  screenshot: ButtonSetting;
  fullscreen: ButtonSetting;
  resetToDefaults: ButtonSetting;
  clearTraceData: ButtonSetting;
};
type DebugSettingId = keyof DebugSettings;

type EffectSettings = {
  animationDuration: RangeSetting;
  castShadows: FlagSetting;
  enableAnimations: FlagSetting;
  enableHoverEffects: FlagSetting;
  showAllBuildingLabels: FlagSetting;
  showOutlines: FlagSetting;
};
type EffectSettingId = keyof EffectSettings;

type LabelSettings = {
  cityLabelMargin: RangeSetting;
  buildingLabelFontSize: RangeSetting;
  buildingLabelLength: RangeSetting;
  buildingLabelOrientation: RangeSetting;
  labelOffset: RangeSetting;
  districtLabelMargin: RangeSetting;
  districtLabelPlacement: SelectSetting<string>;
};
type LabelSettingId = keyof LabelSettings;

type LayoutSettings = {
  layoutEngine: SelectSetting<string>;
  recomputeLayout: ButtonSetting;
  cityLayoutAlgorithm: SelectSetting<string>;
  districtLayoutAlgorithm: SelectSetting<string>;
  buildingLayoutAlgorithm: SelectSetting<string>;
  landscapeScalar: RangeSetting;
  landscapePositionX: RangeSetting;
  landscapePositionY: RangeSetting;
  landscapePositionZ: RangeSetting;
  landscapeRotationX: RangeSetting;
  landscapeRotationY: RangeSetting;
  landscapeRotationZ: RangeSetting;
  cityDistance: RangeSetting;
  cityAspectRatio: RangeSetting;
  cityMargin: RangeSetting;
  cityPadding: RangeSetting;
  districtPadding: RangeSetting;
  buildingFootprint: RangeSetting;
  buildingMetricMapping: SelectSetting<BuildingMetricMapping>;
  buildingMetricBuckets: RangeSetting;
  buildingMetricAnchor: SelectSetting<BuildingMetricAnchor>;
  buildingWidthMetric: SelectSetting<SelectedBuildingMetric>;
  buildingWidthMultiplier: RangeSetting;
  buildingDepthMetric: SelectSetting<SelectedBuildingMetric>;
  buildingDepthMultiplier: RangeSetting;
  buildingHeightMetric: SelectSetting<SelectedBuildingMetric>;
  buildingHeightMultiplier: RangeSetting;
  buildingMargin: RangeSetting;
  openedDistrictHeight: RangeSetting;
  closedDistrictHeight: RangeSetting;
  spiralCenterOffset: RangeSetting;
  spiralGap: RangeSetting;
};
type LayoutSettingId = keyof LayoutSettings;

type MinimapSettings = {
  isMinimapEnabled: FlagSetting;
  minimapBgColor: ColorSetting;
  minimapZoom: RangeSetting;
  minimapMarkerSize: RangeSetting;
  minimapMode: SelectSetting<string>;
  minimapCorner: SelectSetting<string>;
  minimapMarginX: RangeSetting;
  minimapMarginY: RangeSetting;
  minimapWidth: RangeSetting;
  minimapHeight: RangeSetting;
  minimapShape: SelectSetting<string>;
  minimapRotate: FlagSetting;
  layer1: FlagSetting;
  layer2: FlagSetting;
  layer3: FlagSetting;
  layer4: FlagSetting;
  layer6: FlagSetting;
  layer7: FlagSetting;
};
type MinimapSettingId = keyof MinimapSettings;

type SemanticZoomSettings = {
  enableSemanticZoom: FlagSetting;
  semanticZoomUpdateFrequency: RangeSetting;
  semanticZoomHysteresis: RangeSetting;
  collapseSmallDistricts: FlagSetting;
  districtCollapseScreenSize: RangeSetting;
  showCollapsedDistrictSummary: FlagSetting;
  minLabelScreenSize: RangeSetting;
  declutterLabels: FlagSetting;
  labelFadeDuration: RangeSetting;
};
type SemanticZoomSettingId = keyof SemanticZoomSettings;

type MagnifierSettings = {
  isMagnifierActive: FlagSetting;
  magnifierZoom: RangeSetting;
  magnifierExponent: RangeSetting;
  magnifierRadius: RangeSetting;
  magnifierOutlineColor: ColorSetting;
  magnifierOutlineThickness: RangeSetting;
  magnifierAntialias: FlagSetting;
};
type MagnifierSettingId = keyof MagnifierSettings;

/** Metrics of buildings and, like the number of files, of commits only. */
export type ToggleableMetric = `${BuildingMetrics}` | 'fileCount';
export type MetricSettingId = `metric${Capitalize<ToggleableMetric>}`;
export type MetricSettings = Record<MetricSettingId, FlagSetting>;

type XrSettingId = 'autoEnterVr';
type XrSettings = Record<XrSettingId, FlagSetting>;

export type VisualizationSettingId =
  | CameraSettingId
  | ColorSettingId
  | GeometrySettingId
  | CommunicationSettingId
  | ControlSettingId
  | DebugSettingId
  | EffectSettingId
  | LayoutSettingId
  | LabelSettingId
  | MagnifierSettingId
  | MetricSettingId
  | MinimapSettingId
  | SemanticZoomSettingId
  | 'autoEnterVr'
  | ColorOverrideSettingsId
  | GeometryOverrideSettingsId
  | ImmersiveSettingId;

export type VisualizationSettings = CameraSettings &
  CommunicationSettings &
  ControlSettings &
  DebugSettings &
  EffectSettings &
  ColorOverrideSettings &
  GeometryOverrideSettings &
  LayoutSettings &
  LabelSettings &
  MagnifierSettings &
  MetricSettings &
  MinimapSettings &
  SemanticZoomSettings &
  XrSettings &
  ColorSettings &
  GeometrySettings &
  ImmersiveSettings;

type ImmersiveSettings = {
  sphereColor: ColorSetting;
  sphereOpacity: RangeSetting;
  sphereRadius: RangeSetting;
};
type ImmersiveSettingId = keyof ImmersiveSettings;

export enum SettingLevel {
  DEFAULT,
  EXTENDED,
  DEVELOPER,
}

/**
 * Defines a dependency condition for a setting.
 * A setting with a dependsOn condition will only be displayed
 * if the condition is met.
 */
export type SettingDependency =
  | {
      /**
       * The setting ID that this setting depends on
       */
      settingId: VisualizationSettingId;
      /**
       * Single value that must match (equality check)
       */
      value: any;
    }
  | {
      /**
       * The setting ID that this setting depends on
       */
      settingId: VisualizationSettingId;
      /**
       * Array of allowed values. The setting is displayed if the dependent
       * setting's value is one of these values.
       */
      values: any[];
    }
  | {
      /**
       * The setting ID that this setting depends on
       */
      settingId: VisualizationSettingId;
      /**
       * Value that must NOT match (inequality check).
       * The setting is displayed if the dependent setting's value is NOT equal to this value.
       */
      notEqual: any;
    }
  | {
      /**
       * The setting ID that this setting depends on
       */
      settingId: VisualizationSettingId;
      /**
       * Array of values that must NOT match.
       * The setting is displayed if the dependent setting's value is NOT one of these values.
       */
      notValues: any[];
    }
  | {
      /**
       * The setting is displayed if all of these conditions are met.
       */
      allOf: SettingDependency[];
    }
  | {
      /**
       * The setting is displayed if at least one of these conditions is met.
       */
      anyOf: SettingDependency[];
    };

type Setting<T> = {
  value: T;
  group: SettingGroup;
  displayName: string;
  description: string;
  level: SettingLevel;
  /**
   * Optional dependency condition. If specified, this setting will only
   * be displayed if the dependency condition is met.
   */
  dependsOn?: SettingDependency;
};

export interface ButtonSetting extends Setting<boolean> {
  type: 'primary' | 'secondary' | 'success' | 'danger' | 'warning' | 'info' | 'light' | 'dark' | 'link';
  buttonText: string;
  readonly isButtonSetting: true;
}

enum BuildingMetrics {
  size = 'size',
  lineCount = 'lineCount',
  sloc = 'sloc',
  cloc = 'cloc',
  importCount = 'importCount',
  classCount = 'classCount',
  functionCount = 'functionCount',
  variableCount = 'variableCount',
  cyclomaticComplexity = 'cyclomaticComplexity',
  averageCyclomaticComplexity = 'averageCyclomaticComplexity',
  npathComplexity = 'npathComplexity',
  nestedBlockDepth = 'nestedBlockDepth',
  lcom4 = 'lcom4',
  unmaintainabilityIndex = 'unmaintainabilityIndex',
  commitCount = 'commitCount',
  commitActivity = 'commitActivity',
  coreContributorActivity = 'coreContributorActivity',
  knowledgeSilo = 'knowledgeSilo',
  issueActivity = 'issueActivity',
  reviewFriction = 'reviewFriction',
  knowledgeStaleness = 'knowledgeStaleness',
  abandonedKnowledgeSilo = 'abandonedKnowledgeSilo',
  spanCount = 'spanCount',
  traceCount = 'traceCount',
  logCount = 'logCount',
  metricCount = 'metricCount',
  errorSpanCount = 'errorSpanCount',
  errorLogCount = 'errorLogCount',
  averageSpanDuration = 'averageSpanDuration',
  metricDataPointCount = 'metricDataPointCount',
}

export const BUILDING_METRIC_NAMES = Object.values(BuildingMetrics);

/** Code metrics whose values are not integers. */
export const FRACTIONAL_CODE_METRICS: ReadonlySet<string> = new Set([
  BuildingMetrics.averageCyclomaticComplexity,
  BuildingMetrics.unmaintainabilityIndex,
]);

export enum SelectedBuildingMetric {
  None = 'None',
  size = 'size',
  lineCount = 'lineCount',
  sloc = 'sloc',
  cloc = 'cloc',
  importCount = 'importCount',
  classCount = 'classCount',
  functionCount = 'functionCount',
  variableCount = 'variableCount',
  cyclomaticComplexity = 'cyclomaticComplexity',
  averageCyclomaticComplexity = 'averageCyclomaticComplexity',
  npathComplexity = 'npathComplexity',
  nestedBlockDepth = 'nestedBlockDepth',
  lcom4 = 'lcom4',
  unmaintainabilityIndex = 'unmaintainabilityIndex',
  commitCount = 'commitCount',
  commitActivity = 'commitActivity',
  coreContributorActivity = 'coreContributorActivity',
  knowledgeSilo = 'knowledgeSilo',
  issueActivity = 'issueActivity',
  reviewFriction = 'reviewFriction',
  knowledgeStaleness = 'knowledgeStaleness',
  abandonedKnowledgeSilo = 'abandonedKnowledgeSilo',
  spanCount = 'spanCount',
  traceCount = 'traceCount',
  logCount = 'logCount',
  metricCount = 'metricCount',
  errorSpanCount = 'errorSpanCount',
  errorLogCount = 'errorLogCount',
  averageSpanDuration = 'averageSpanDuration',
  metricDataPointCount = 'metricDataPointCount',
}

export const SELECTED_BUILDING_METRIC_OPTIONS: SelectedBuildingMetric[] = [
  SelectedBuildingMetric.None,
  SelectedBuildingMetric.size,
  SelectedBuildingMetric.lineCount,
  SelectedBuildingMetric.sloc,
  SelectedBuildingMetric.cloc,
  SelectedBuildingMetric.importCount,
  SelectedBuildingMetric.classCount,
  SelectedBuildingMetric.functionCount,
  SelectedBuildingMetric.variableCount,
  SelectedBuildingMetric.cyclomaticComplexity,
  SelectedBuildingMetric.averageCyclomaticComplexity,
  SelectedBuildingMetric.npathComplexity,
  SelectedBuildingMetric.nestedBlockDepth,
  SelectedBuildingMetric.lcom4,
  SelectedBuildingMetric.unmaintainabilityIndex,
  SelectedBuildingMetric.commitCount,
  SelectedBuildingMetric.commitActivity,
  SelectedBuildingMetric.coreContributorActivity,
  SelectedBuildingMetric.knowledgeSilo,
  SelectedBuildingMetric.issueActivity,
  SelectedBuildingMetric.reviewFriction,
  SelectedBuildingMetric.knowledgeStaleness,
  SelectedBuildingMetric.abandonedKnowledgeSilo,
  SelectedBuildingMetric.spanCount,
  SelectedBuildingMetric.traceCount,
  SelectedBuildingMetric.logCount,
  SelectedBuildingMetric.metricCount,
  SelectedBuildingMetric.errorSpanCount,
  SelectedBuildingMetric.errorLogCount,
  SelectedBuildingMetric.averageSpanDuration,
  SelectedBuildingMetric.metricDataPointCount,
];

export function sortBuildingMetricNames(names: Iterable<string>): string[] {
  const orderIndex = new Map<string, number>(BUILDING_METRIC_NAMES.map((name, index) => [name, index]));

  return [...names].sort((a, b) => {
    const indexA = orderIndex.get(a) ?? Number.MAX_SAFE_INTEGER;
    const indexB = orderIndex.get(b) ?? Number.MAX_SAFE_INTEGER;
    if (indexA !== indexB) {
      return indexA - indexB;
    }
    return a.localeCompare(b);
  });
}

export function getOrderedBuildingMetricEntries<T>(metrics: Record<string, T>): [string, T][] {
  return sortBuildingMetricNames(Object.keys(metrics)).map((name) => [name, metrics[name]]);
}

export enum BuildingMetricMapping {
  Linear = 'Linear',
  Logarithmic = 'Logarithmic',
  BucketCount = 'BucketCount',
}

/**
 * The quantile of a metric's values that maps to the largest building size. Larger values are sized like it, so
 * that a few outliers neither tower over all other buildings nor squeeze them into the bottom of the range.
 */
export enum BuildingMetricAnchor {
  Max = 'max',
  P99 = 'p99',
  P95 = 'p95',
  P90 = 'p90',
}

const BUILDING_METRIC_ANCHOR_QUANTILES: Record<BuildingMetricAnchor, number> = {
  [BuildingMetricAnchor.Max]: 1,
  [BuildingMetricAnchor.P99]: 0.99,
  [BuildingMetricAnchor.P95]: 0.95,
  [BuildingMetricAnchor.P90]: 0.9,
};

export function getBuildingMetricAnchorQuantile(anchor: BuildingMetricAnchor): number {
  return BUILDING_METRIC_ANCHOR_QUANTILES[anchor] ?? 1;
}

export interface FlagSetting extends Setting<boolean> {
  readonly isFlagSetting: true;
}

export interface ColorSetting extends Setting<string> {
  readonly isColorSetting: true;
}

export interface RangeSetting extends Setting<number> {
  range: {
    min: number;
    max: number;
    step: number;
  };
  readonly isRangeSetting: true;
}

export interface SelectSetting<T> extends Setting<T> {
  options: T[];
  readonly isSelectSetting: true;
}

export function isRangeSetting(x: unknown): x is RangeSetting {
  return {}.hasOwnProperty.call(x, 'isRangeSetting');
}

export function isColorSetting(x: unknown): x is ColorSetting {
  return {}.hasOwnProperty.call(x, 'isColorSetting');
}

export function isFlagSetting(x: unknown): x is FlagSetting {
  return {}.hasOwnProperty.call(x, 'isFlagSetting');
}

/**
 * Checks if a setting's dependency condition is met.
 * Returns true if the setting has no dependency or if the dependency is satisfied.
 */
export function isSettingDependencyMet(
  dependsOn: SettingDependency | undefined,
  allSettings: VisualizationSettings
): boolean {
  if (dependsOn === undefined) {
    return true;
  }

  if ('allOf' in dependsOn) {
    return dependsOn.allOf.every((dependency) => isSettingDependencyMet(dependency, allSettings));
  }

  if ('anyOf' in dependsOn) {
    return dependsOn.anyOf.some((dependency) => isSettingDependencyMet(dependency, allSettings));
  }

  const dependentValue = allSettings[dependsOn.settingId].value;

  // Check for single value equality
  if ('value' in dependsOn) {
    return dependentValue === dependsOn.value;
  }

  // Check for array of allowed values
  if ('values' in dependsOn) {
    return dependsOn.values.includes(dependentValue);
  }

  // Check for not equal condition
  if ('notEqual' in dependsOn) {
    return dependentValue !== dependsOn.notEqual;
  }

  // Check for array of not allowed values
  if ('notValues' in dependsOn) {
    return !dependsOn.notValues.includes(dependentValue);
  }

  return false;
}

export function isButtonSetting(x: unknown): x is ButtonSetting {
  return {}.hasOwnProperty.call(x, 'isButtonSetting');
}

export function isSelectSetting<T>(x: unknown): x is SelectSetting<T> {
  return {}.hasOwnProperty.call(x, 'isSelectSetting');
}
