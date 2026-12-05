import { create } from 'zustand';

export type LibrarySection = 'favourites' | 'recent' | 'playlists' | 'downloads';

interface LibraryState {
  /** The list whose sheet is open, or was open last (it stays while the sheet slides away). */
  section: LibrarySection;
  open: boolean;
  show: (section: LibrarySection) => void;
  close: () => void;
}

/** Which of the Library's lists is up. Kept outside the screen so Home and Settings can open one there. Not saved. */
export const useLibraryStore = create<LibraryState>()((set) => ({
  section: 'favourites',
  open: false,
  show: (section) => set({ section, open: true }),
  close: () => set({ open: false }),
}));
