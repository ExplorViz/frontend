import { create } from 'zustand';

type ShortcutOverlayState = {
  /** Whether the overlay that lists the keyboard shortcuts is shown. */
  show: boolean;
  setShow(show: boolean): void;
  toggle(): void;
};

export const useShortcutOverlayStore = create<ShortcutOverlayState>((set) => ({
  show: false,
  setShow: (show) => set({ show }),
  toggle: () => set((state) => ({ show: !state.show })),
}));
