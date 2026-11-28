import type { GroupImageAlignment, GroupImageGradient, GroupImageTint } from '../types';

export const MAX_GROUP_IMAGE_LENGTH = 20 * 1024 * 1024;
export const DEFAULT_GROUP_IMAGE_SIZE = 1024;
export const DEFAULT_GROUP_IMAGE_HEIGHT = 150;
export const MAX_GROUP_IMAGE_DISPLAY_SIZE = 2000;

export const GROUP_IMAGE_TINTS: Record<GroupImageTint, string> = {
  warm: 'rgba(255, 164, 64, 0.25)',
  cool: 'rgba(64, 145, 255, 0.25)',
  rose: 'rgba(255, 80, 135, 0.25)',
  violet: 'rgba(150, 90, 255, 0.25)',
  green: 'rgba(60, 190, 130, 0.25)',
  sepia: 'rgba(150, 105, 55, 0.3)',
};

export const GROUP_IMAGE_GRADIENTS: Record<GroupImageGradient, readonly [string, string]> = {
  dark: ['transparent', 'rgba(0, 0, 0, 0.55)'],
  'dark-top': ['rgba(0, 0, 0, 0.55)', 'transparent'],
  light: ['transparent', 'rgba(255, 255, 255, 0.6)'],
  warm: ['transparent', 'rgba(255, 140, 50, 0.55)'],
  cool: ['transparent', 'rgba(50, 120, 255, 0.55)'],
};

export function isGroupImageDisplaySize(value: unknown): value is number | null | undefined {
  return value == null || typeof value === 'number' && Number.isInteger(value) &&
    value >= 1 && value <= MAX_GROUP_IMAGE_DISPLAY_SIZE;
}

export function isGroupImageAlignment(value: unknown): value is GroupImageAlignment | null | undefined {
  return value == null || value === 'left' || value === 'center' || value === 'right';
}

export function isGroupImageTint(value: unknown): value is GroupImageTint | null | undefined {
  return value == null || typeof value === 'string' && Object.prototype.hasOwnProperty.call(GROUP_IMAGE_TINTS, value);
}

export function isGroupImageGradient(value: unknown): value is GroupImageGradient | null | undefined {
  return value == null || typeof value === 'string' && Object.prototype.hasOwnProperty.call(GROUP_IMAGE_GRADIENTS, value);
}

export function isGroupImageBackground(value: unknown): value is string | null | undefined {
  return value == null || typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
}

export function groupImageDisplayStyle(width?: number | null, height?: number | null, alignment?: GroupImageAlignment | null, aspectRatio?: number) {
  const displayHeight = height ?? DEFAULT_GROUP_IMAGE_HEIGHT;
  const imageWidth: number | '100%' = aspectRatio ? Math.min(width ?? Infinity, displayHeight * aspectRatio) : width ?? '100%';
  return {
    width: imageWidth,
    maxWidth: '100%' as const,
    height: displayHeight,
    alignSelf: alignment === 'left' ? 'flex-start' as const : alignment === 'right' ? 'flex-end' as const : 'center' as const,
  };
}

export function isGroupImage(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > MAX_GROUP_IMAGE_LENGTH) return false;
  const prefix = /^data:image\/(jpeg|png);base64,/.exec(value)?.[0];
  if (!prefix) return false;
  const data = value.slice(prefix.length);
  return data.length > 0 && data.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(data);
}
