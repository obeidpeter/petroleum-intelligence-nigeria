// The shape of each map layer and the form of each status. The map, its legend, the lists and the
// records draw them from here, so a mark looks the same everywhere.
import { formatDate } from '../../../shared/format.ts';
import type { Entity } from '../../../shared/types.ts';

export type Shape = Entity.Layer['shape'];
export type LayerGroup = Entity.Layer['group'];
export type AssetStatus = Entity.Asset['status'];

/** Paths round the point 0 0. Each fits into a circle with a radius of 8.5. */
export const shapePaths: Record<Shape, string> = {
  circle: 'M-5.6 0a5.6 5.6 0 1 0 11.2 0a5.6 5.6 0 1 0 -11.2 0Z',
  triangle: 'M0 -6.8L6.6 5.2H-6.6Z',
  'triangle-down': 'M0 6.8L6.6 -5.2H-6.6Z',
  square: 'M-5.2 -5.2H5.2V5.2H-5.2Z',
  diamond: 'M0 -7.2L5.8 0L0 7.2L-5.8 0Z',
  pentagon: 'M0 -6.8L6.47 -2.1L4 5.5H-4L-6.47 -2.1Z',
  hexagon: 'M6.6 0L3.3 5.72H-3.3L-6.6 0L-3.3 -5.72H3.3Z',
  cross: 'M-2.3 -6.4H2.3V-2.3H6.4V2.3H2.3V6.4H-2.3V2.3H-6.4V-2.3H-2.3Z',
  star: 'M0 -7.8L2 -2.75L7.42 -2.41L3.23 1.05L4.58 6.31L0 3.4L-4.58 6.31L-3.23 1.05L-7.42 -2.41L-2 -2.75Z',
};

/** Where the dot of "not stated" stands: a triangle has its middle below or above the point. */
export const dotHeights: Partial<Record<Shape, number>> = { triangle: 1.2, 'triangle-down': -1.2 };

/**
 * "running" is filled. "stopped" is open: idle, being restored, under construction or planned.
 * "unknown" is open with a dot, because the sources do not say, and that is not the same.
 */
export type ShapeState = 'running' | 'stopped' | 'unknown';

export const shapeState = (status: AssetStatus): ShapeState =>
  status === 'operating' ? 'running' : status === 'not-stated' ? 'unknown' : 'stopped';

export const statusNames: Record<AssetStatus, string> = {
  operating: 'Operating',
  commissioning: 'Starting up',
  'under-construction': 'Under construction',
  rehabilitation: 'Being restored',
  planned: 'Planned',
  idle: 'Not running',
  'not-stated': 'Status not stated',
};

/** "Planned, as of 9 March 2025": a status is what a source reported for that day. */
export const describeStatus = (status: AssetStatus, asOf?: string | undefined): string =>
  asOf ? `${statusNames[status]}, as of ${formatDate(asOf)}` : statusNames[status];

/** True for a mark that stands for an area. It has a broken ring and is never a place to go to. */
export const isApproximate = (precision: Entity.Asset['precision']): boolean =>
  precision === 'region';
