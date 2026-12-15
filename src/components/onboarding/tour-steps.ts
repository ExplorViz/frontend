import type { TourStep } from 'explorviz-frontend/src/utils/onboarding/tour';

/**
 * The stops of the onboarding tour on the visualization page, in order. Each `target` is the `data-tour` attribute
 * of the element it points at; a step whose element isn't shown is skipped,
 * and a step without a target is shown in the middle of the page without highlighting anything.
 */
export const VISUALIZATION_TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'welcome',
    target: null,
    title: 'Welcome to ExplorViz',
    body: 'This short tour shows the main parts of the visualization. Use the arrow keys or the buttons below to move on, or press Escape to skip it. You can restart it any time from the ? menu in the top right.',
  },
  {
    id: 'canvas',
    target: null,
    title: 'The Landscape',
    body: 'Your Landscape is drawn as Cities. A City can represent an application and is made of Districts (e.g. directories) and Buildings (e.g. files).',
  },
  {
    id: 'controls',
    target: null,
    title: 'Controls',
    body: 'Drag with the left mouse button to move, with the right one to rotate, and scroll to zoom. Click a Building or District to see its details, double-click a District to open or close it, and right-click for more actions.',
  },
  {
    id: 'landscape',
    target: 'landscape',
    title: 'Current Landscape',
    body: 'The name of the open Landscape and the kind of data shown. Click it to return to the list of Landscapes.',
  },
  {
    id: 'filter',
    target: 'panel-button-filter',
    title: 'Filter',
    body: 'Hide Cities, Districts and Buildings, e.g. by name, language or metric, and save filters as presets.',
  },
  {
    id: 'search',
    target: 'panel-button-search',
    title: 'Search',
    body: 'Find Cities, Districts and Buildings by name and jump to them.',
  },
  {
    id: 'trace-player',
    target: 'panel-button-trace-player',
    title: 'Trace Player',
    body: 'Replay a trace step by step along the communication between Buildings.',
  },
  {
    id: 'repo-analysis',
    target: 'panel-button-repo-analysis',
    title: 'Repo Analysis',
    body: 'Analyze a Git repository and see its analysis runs.',
  },
  {
    id: 'k8s-diagrams',
    target: 'panel-button-k8s-diagrams',
    title: 'Kubernetes Diagrams',
    body: 'Show diagrams of the Kubernetes deployment the Landscape runs in.',
  },
  {
    id: 'entity-config',
    target: 'panel-button-entity-config',
    title: 'Entity Config',
    body: 'Change how Buildings and Districts look, e.g. which metric sets their height or color.',
  },
  {
    id: 'collaboration',
    target: 'panel-button-collaboration',
    title: 'Collaboration',
    body: 'Open or join a Room to explore the Landscape with others. Participants see each other’s cameras and highlights.',
  },
  {
    id: 'vscode-extension',
    target: 'panel-button-extension',
    title: 'VS Code Extension',
    body: 'Connect to the VS Code extension to open Buildings in your editor.',
  },
  {
    id: 'snapshot',
    target: 'panel-button-snapshot',
    title: 'Snapshot',
    body: 'Save the current exploration as a Snapshot (selected data, camera position, closed Districts, highlights and annotations) to reopen or share it later.',
  },
  {
    id: 'settings',
    target: 'panel-button-settings',
    title: 'Settings',
    body: 'Everything else, from colors and labels to mouse controls.',
  },
  {
    id: 'bottom-bar',
    target: 'bottom-bar',
    title: 'Time and history',
    body: 'Choose what is shown: the runtime timeline of Timestamps, the Commit tree of the analyzed repositories, or metrics. Selecting Timestamps or Commits changes what the City shows.',
  },
  {
    id: 'help',
    target: 'help-menu',
    title: 'Help',
    body: 'Restart this tour, turn on “What’s this?” mode or list the keyboard shortcuts from this menu. In that mode, pointing at or clicking a part of the page explains it.',
  },
];
