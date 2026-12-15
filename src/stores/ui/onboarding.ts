import { create } from 'zustand';

import { markTourSeen } from 'explorviz-frontend/src/utils/onboarding/tour';

type OnboardingState = {
  /** Whether the onboarding tour is shown. */
  tourOpen: boolean;
  /** Whether "What's this?" mode is on, in which clicking a part of the UI explains it. */
  whatsThis: boolean;
  startTour(): void;
  /** Ends the tour (finished, skipped or closed) and remembers that it was seen. */
  endTour(): void;
  setWhatsThis(on: boolean): void;
};

export const useOnboardingStore = create<OnboardingState>((set) => ({
  tourOpen: false,
  whatsThis: false,
  startTour: () => set({ tourOpen: true, whatsThis: false }),
  endTour: () => {
    markTourSeen();
    set({ tourOpen: false });
  },
  setWhatsThis: (on) => set(on ? { whatsThis: true, tourOpen: false } : { whatsThis: false }),
}));
