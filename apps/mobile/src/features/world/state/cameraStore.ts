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

/**
 * Where the zoom buttons stop. Zoom 1 is one of them, so stepping out and back in
 * returns to the framing the map opened with.
 */
const ZOOM_STOPS = [MIN_MAP_ZOOM, 1, 1.6, 2.5, MAX_MAP_ZOOM];

/** A stop nearer than this is skipped: after a pinch, a tap would hardly show. */
const LEAST_STEP = 1.1;

/** The next stop past `zoom`, up or down. Past the last one, the limit itself. */
export function steppedZoom(zoom: number, direction: 1 | -1): number {
  'worklet';
  const stops = ZOOM_STOPS.filter((stop) =>
    direction === 1 ? stop >= zoom * LEAST_STEP : stop <= zoom / LEAST_STEP,
  );
  return clampZoom(direction === 1 ? Math.min(...stops) : Math.max(...stops));
}

/** The limit the zoom is at, or null between them. */
export function zoomLimit(zoom: number): 'min' | 'max' | null {
  'worklet';
  if (zoom >= MAX_MAP_ZOOM) return 'max';
  return zoom <= MIN_MAP_ZOOM ? 'min' : null;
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
