import { create } from 'zustand';

export const MIN_MAP_ZOOM = 0.75;
export const MAX_MAP_ZOOM = 4;

export type CameraState = {
  centerX: number;
  centerY: number;
  zoom: number;
  selectedX: number | null;
  selectedY: number | null;
  /** Counts the requests to go back to the city, so the map can answer one from outside it. */
  resetCount: number;
  setCamera: (centerX: number, centerY: number, zoom: number) => void;
  selectCoordinate: (x: number, y: number) => void;
  clearSelection: () => void;
  resetTo: (x: number, y: number) => void;
};

export function clampZoom(zoom: number): number {
  'worklet';
  return Math.min(MAX_MAP_ZOOM, Math.max(MIN_MAP_ZOOM, zoom));
}

export const useCameraStore = create<CameraState>((set) => ({
  centerX: 0,
  centerY: 0,
  zoom: 1,
  selectedX: null,
  selectedY: null,
  resetCount: 0,
  setCamera: (centerX, centerY, zoom) => set({ centerX, centerY, zoom: clampZoom(zoom) }),
  selectCoordinate: (selectedX, selectedY) => set({ selectedX, selectedY }),
  clearSelection: () => set({ selectedX: null, selectedY: null }),
  resetTo: (centerX, centerY) =>
    set((state) => ({
      centerX,
      centerY,
      zoom: 1,
      selectedX: null,
      selectedY: null,
      resetCount: state.resetCount + 1,
    })),
}));
