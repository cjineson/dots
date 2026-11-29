import type { GroupImageAlignment, GroupImageGradient, GroupImageTint, ImageCrop } from '../types';

export const MAX_GROUP_IMAGE_LENGTH = 20 * 1024 * 1024;
export const DEFAULT_GROUP_IMAGE_SIZE = 1024;
export const DEFAULT_GROUP_IMAGE_HEIGHT = 150;
export const MAX_GROUP_IMAGE_DISPLAY_SIZE = 2000;

export function isGroupImageFilter(value: unknown, max: number): value is number | null | undefined {
  return value == null || typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max;
}

export function isImageCrop(value: unknown): value is ImageCrop | null | undefined {
  if (value == null) return true;
  if (typeof value !== 'object' || Array.isArray(value)) return false;
  const crop = value as Record<string, unknown>;
  return typeof crop.x === 'number' && Number.isFinite(crop.x) && crop.x >= 0 &&
    typeof crop.y === 'number' && Number.isFinite(crop.y) && crop.y >= 0 &&
    typeof crop.width === 'number' && Number.isFinite(crop.width) && crop.width > 0 &&
    typeof crop.height === 'number' && Number.isFinite(crop.height) && crop.height > 0 &&
    crop.x + crop.width <= 1.000000001 && crop.y + crop.height <= 1.000000001;
}

export function parseStoredImageCrop(value: string | null): ImageCrop | null {
  if (value === null) return null;
  const parsed: unknown = JSON.parse(value);
  if (!isImageCrop(parsed) || !parsed) throw new Error('The saved group image crop is invalid.');
  return parsed;
}

export function moveImageCrop(crop: ImageCrop, mode: 'move' | 'resize-nw' | 'resize-se', dx: number, dy: number): ImageCrop {
  const min = 0.02;
  if (mode === 'move') {
    return { ...crop, x: Math.max(0, Math.min(1 - crop.width, crop.x + dx)), y: Math.max(0, Math.min(1 - crop.height, crop.y + dy)) };
  }
  if (mode === 'resize-se') {
    return { ...crop, width: Math.max(Math.min(min, 1 - crop.x), Math.min(1 - crop.x, crop.width + dx)),
      height: Math.max(Math.min(min, 1 - crop.y), Math.min(1 - crop.y, crop.height + dy)) };
  }
  const right = crop.x + crop.width;
  const bottom = crop.y + crop.height;
  const x = Math.max(0, Math.min(right - Math.min(min, right), crop.x + dx));
  const y = Math.max(0, Math.min(bottom - Math.min(min, bottom), crop.y + dy));
  return { x, y, width: right - x, height: bottom - y };
}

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

export function groupImageBackgroundTextColor(background: string): string {
  const channels = [1, 3, 5].map((offset) => {
    const channel = parseInt(background.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722 > 0.179 ? '#000000' : '#FFFFFF';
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
