import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useShallow } from 'zustand/react/shallow';

export type EdgeBundlingAlgorithm = 'None' | '3D-HAP' | 'Force-directed';

/** The user settings that affect how communication is drawn. */
export function useCommunicationSettings() {
  return useUserSettingsStore(
    useShallow((state) => {
      const settings = state.visualizationSettings;
      return {
        color: settings.communicationColor.value,
        thickness: settings.commThickness.value,
        curveHeight: settings.curvyCommHeight.value,
        curveHeightDependsOnDistance: settings.commCurveHeightDependsOnDistance.value,
        enableHoverEffects: settings.enableHoverEffects.value,
        highlightedEntityColor: state.colors?.highlightedEntityColor,

        arrowColor: settings.communicationArrowColor.value,
        arrowOffset: settings.commArrowOffset.value,
        arrowWidth: settings.commArrowSize.value,

        enableEdgeColoring: settings.enableEdgeColoring.value,
        startColor: settings.communicationStartColor.value,
        endColor: settings.communicationEndColor.value,

        edgeBundlingAlgorithm: settings.edgeBundlingAlgorithm.value as EdgeBundlingAlgorithm,
        beta: settings.beta.value,
        scatterRadius: settings.scatterRadius.value,
        streamline: settings.edgeBundlingStreamline.value,
        leafPackagesOnly: settings.leafPackagesOnly.value,
        classElevation: settings.hapClassElevation.value,
        packageElevation: settings.hapPackageElevation.value,
        applicationElevation: settings.hapApplicationElevation.value,
        useRelativeElevation: settings.hapUseRelativeElevation.value,
        isCircleLayout: settings.buildingLayoutAlgorithm.value === 'circle',
      };
    })
  );
}

export type CommunicationSettings = ReturnType<typeof useCommunicationSettings>;
