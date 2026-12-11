import type { Building, City, District } from 'explorviz-frontend/src/schemes/flat-landscape';
import type { LabelKind } from 'explorviz-frontend/src/semantic-zoom/label-placement';
import type BoxLayout from 'explorviz-frontend/src/utils/layout/box-layout';
import {
  computeDistrictLabelPosition,
  getBuildingLabelFontSize,
  getCityLabelLayout,
  getDistrictLabelFontSize,
  getTextWidth,
  runsAlongDepth,
} from 'explorviz-frontend/src/utils/layout/label-utils';

/*
 * Where the labels are in the world and how large their text is, worked out
 * from the layout without mounting them: semantic zoom decides which labels to
 * mount, so it cannot ask the labels themselves. The boxes approximate what
 * the label components draw (same font sizes and positions, text width
 * estimated per character); that is plenty to tell readable from unreadable
 * and overlapping from apart.
 */

/** The text of a label as a flat box in world space. */
export type LabelBox = {
  kind: LabelKind;
  /** Depth in the District tree, for District labels. */
  level: number;
  /** Center, in world units. */
  x: number;
  y: number;
  z: number;
  /** Half the box along the text (ax, az) and across it (bx, bz), in world units on the ground plane. */
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** Height of the text, in world units. */
  fontSize: number;
  /** The City the label is in. */
  cityId: string;
  /** The District a Building is directly in. */
  parentDistrictId: string | undefined;
  /** The District or City a Building label is shown for when that is hovered or highlighted. */
  parentId: string | undefined;
};

/** What the boxes are computed from; one snapshot of the stores and settings. */
export type GeometryContext = {
  landscapeScale: number;
  /** World position of the landscape's origin. */
  origin: { x: number; y: number; z: number };
  getLayout: (entityId: string) => BoxLayout | undefined;
  cities: Record<string, City>;
  districts: Record<string, District>;
  buildings: Record<string, Building>;
  /** The Districts as drawn (closed by the user or collapsed by zoom). */
  closedDistrictIds: ReadonlySet<string>;
  closedCityIds: ReadonlySet<string>;
  /** Collapsed by zoom (not closed by the user): their labels summarize them. */
  zoomCollapsedDistrictIds: ReadonlySet<string>;
  showCollapsedDistrictSummary: boolean;
  minimizesClosedDistricts: boolean;
  minimizesClosedCities: boolean;
  settings: {
    buildingLabelFontSize: number;
    buildingLabelLength: number;
    buildingMargin: number;
    buildingLabelOrientation: number;
    labelOffset: number;
    districtLabelMargin: number;
    districtLabelPlacement: string;
    districtPadding: number;
    openedDistrictHeight: number;
    closedDistrictHeight: number;
    cityLabelMargin: number;
  };
};

const buildingCounts = new WeakMap<Record<string, District>, Map<string, number>>();

/** How many Buildings a District contains, including those of the Districts inside it. */
export function countBuildingsInDistrict(districtId: string, districts: Record<string, District>): number {
  let counts = buildingCounts.get(districts);
  if (!counts) {
    counts = new Map();
    buildingCounts.set(districts, counts);
  }
  const cached = counts.get(districtId);
  if (cached !== undefined) return cached;
  const district = districts[districtId];
  let count = district?.buildingIds.length ?? 0;
  district?.districtIds.forEach((childId) => (count += countBuildingsInDistrict(childId, districts)));
  counts.set(districtId, count);
  return count;
}

/** The text of a District label: its name, plus the number of its Buildings while collapsed by zoom. */
export function getDistrictLabelName(name: string, buildingCount: number | undefined): string {
  return buildingCount === undefined ? name : `${name} · ${buildingCount}`;
}

const districtLevels = new WeakMap<Record<string, District>, Map<string, number>>();

function getDistrictLevel(districtId: string, districts: Record<string, District>): number {
  let levels = districtLevels.get(districts);
  if (!levels) {
    levels = new Map();
    districtLevels.set(districts, levels);
  }
  const cached = levels.get(districtId);
  if (cached !== undefined) return cached;
  const parentId = districts[districtId]?.parentDistrictId;
  const level = parentId && parentId !== districtId ? getDistrictLevel(parentId, districts) + 1 : 0;
  levels.set(districtId, level);
  return level;
}

/** The label box of a City, District or Building in its City; undefined if it has no label (or no layout). */
export function computeLabelBox(kind: LabelKind, id: string, context: GeometryContext): LabelBox | undefined {
  switch (kind) {
    case 'building':
      return computeBuildingLabelBox(id, context);
    case 'district':
      return computeDistrictLabelBox(id, context);
    case 'city':
      return computeCityLabelBox(id, context);
  }
}

/**
 * A box in the local coordinates of a City, turned into world space. The text
 * lies flat; `angle` turns it around the vertical axis (0: along x).
 */
function toWorldBox(
  kind: LabelKind,
  cityId: string,
  local: { x: number; y: number; z: number },
  angle: number,
  textWidth: number,
  textHeight: number,
  context: GeometryContext,
  extra: Partial<LabelBox> = {}
): LabelBox | undefined {
  const cityLayout = context.getLayout(cityId);
  if (!cityLayout) return undefined;
  const s = context.landscapeScale;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const halfWidth = (textWidth / 2) * s;
  const halfHeight = (textHeight / 2) * s;
  return {
    kind,
    level: 0,
    x: context.origin.x + (cityLayout.positionX + local.x) * s,
    y: context.origin.y + (cityLayout.positionY + local.y) * s,
    z: context.origin.z + (cityLayout.positionZ + local.z) * s,
    ax: cos * halfWidth,
    az: -sin * halfWidth,
    bx: -sin * halfHeight,
    bz: -cos * halfHeight,
    fontSize: textHeight * s,
    cityId,
    parentDistrictId: undefined,
    parentId: undefined,
    ...extra,
  };
}

function computeBuildingLabelBox(id: string, context: GeometryContext): LabelBox | undefined {
  const building = context.buildings[id];
  const layout = context.getLayout(id);
  if (!building || !layout) return undefined;
  const { settings } = context;
  // As getTruncatedDisplayName, without looking up annotations for every Building.
  const text =
    building.name.length > settings.buildingLabelLength
      ? building.name.substring(0, settings.buildingLabelLength) + '...'
      : building.name;
  const fontSize = getBuildingLabelFontSize(
    text,
    layout.width,
    layout.depth,
    settings.buildingMargin,
    settings.buildingLabelOrientation,
    settings.buildingLabelFontSize
  );
  const local = {
    x: layout.positionX + layout.width / 2,
    y: layout.positionY + layout.height + settings.labelOffset,
    z: layout.positionZ + layout.depth / 2,
  };
  return toWorldBox(
    'building',
    building.parentCityId,
    local,
    settings.buildingLabelOrientation,
    getTextWidth(text, fontSize),
    fontSize,
    context,
    {
      parentDistrictId: building.parentDistrictId,
      parentId: building.parentDistrictId || building.parentCityId,
    }
  );
}

function computeDistrictLabelBox(id: string, context: GeometryContext): LabelBox | undefined {
  const district = context.districts[id];
  const layout = context.getLayout(id);
  if (!district || !layout) return undefined;
  const { settings } = context;
  const isOpen = !context.closedDistrictIds.has(id);
  const fontSize = getDistrictLabelFontSize(
    isOpen,
    context.minimizesClosedDistricts && !isOpen,
    layout.width,
    settings.districtLabelMargin
  );
  const alongDepth = runsAlongDepth(settings.districtLabelPlacement);
  const available = (alongDepth ? layout.depth : layout.width) - 2 * settings.districtPadding;
  const summarized = context.showCollapsedDistrictSummary && context.zoomCollapsedDistrictIds.has(id);
  const text = getDistrictLabelName(
    district.name,
    summarized ? countBuildingsInDistrict(id, context.districts) : undefined
  );
  const position = computeDistrictLabelPosition(
    settings.districtLabelPlacement,
    isOpen,
    layout,
    settings.openedDistrictHeight,
    settings.closedDistrictHeight,
    settings.labelOffset,
    settings.districtLabelMargin
  );
  // Long names are truncated to the District (see CityDistrictLabel).
  const textWidth = Math.min(getTextWidth(text, fontSize), Math.max(available, getTextWidth('abc...', fontSize)));
  return toWorldBox(
    'district',
    district.parentCityId,
    position,
    alongDepth ? Math.PI / 2 : 0,
    textWidth,
    fontSize,
    context,
    { level: getDistrictLevel(id, context.districts) }
  );
}

function computeCityLabelBox(id: string, context: GeometryContext): LabelBox | undefined {
  const city = context.cities[id];
  const layout = context.getLayout(id);
  if (!city || !layout) return undefined;
  const { settings } = context;
  const isClosed = context.closedCityIds.has(id);
  const labelLayout = getCityLabelLayout(
    isClosed,
    context.minimizesClosedCities && isClosed,
    layout.width,
    layout.depth,
    settings.cityLabelMargin,
    settings.districtLabelPlacement
  );
  if (!labelLayout) return undefined;
  const fullWidth = getTextWidth(city.name, labelLayout.fontSize);
  const lines = labelLayout.maxWidth ? Math.max(1, Math.ceil(fullWidth / labelLayout.maxWidth)) : 1;
  const local = {
    x: layout.width / 2 + labelLayout.offsetX,
    y: layout.height + (isClosed ? settings.closedDistrictHeight : 0) + settings.labelOffset,
    z: layout.depth / 2 + labelLayout.offsetZ,
  };
  return toWorldBox(
    'city',
    id,
    local,
    runsAlongDepth(settings.districtLabelPlacement) ? Math.PI / 2 : 0,
    labelLayout.maxWidth ? Math.min(fullWidth, labelLayout.maxWidth) : fullWidth,
    labelLayout.fontSize * lines,
    context
  );
}
