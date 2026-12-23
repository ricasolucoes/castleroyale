// On native, Skia is ready before any JavaScript runs. The browser has to fetch
// it first: see WorldMap.web.tsx.
export { MapCanvas as WorldMap } from './MapCanvas';
