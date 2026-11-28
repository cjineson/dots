import { clampFontSize } from './fontSize';
import type { PaletteId } from '../theme';
import { isGroupImage, isGroupImageBackground } from './groupDetails';

export type SwipeMode = 'normal' | 'firm' | 'off';
// Bar size is the scroll/zoom control button height in px.
export type BarSize = number;
export type AppBackgroundGradient = 'none' | 'dark' | 'light' | 'warm' | 'cool';

export const MIN_BAR_SIZE = 16;
export const MAX_BAR_SIZE = 92;
export const BAR_SIZE_STEP = 2;
export const MAX_APP_BACKGROUND_IMAGE_SIZE = 3072;

// Earlier versions stored named sizes.
const LEGACY_BAR_SIZES: Record<string, BarSize> = {
  xxs: 24, xs: 32, s: 48, m: 60, l: 76, xl: 92, normal: 60, large: 76, huge: 92,
};

export function clampBarSize(size: number) {
  return Math.max(MIN_BAR_SIZE, Math.min(MAX_BAR_SIZE, Math.round(size)));
}

export type AppSettings = {
  keepAwake: boolean;
  defaultFontSize: number;
  showPerformanceEditButton: boolean;
  showPerformanceSettingsButton: boolean;
  swipeMode: SwipeMode;
  highContrast: boolean;
  palette: PaletteId;
  backgroundColor: string | null;
  backgroundGradient: AppBackgroundGradient;
  backgroundImage: string | null;
  backgroundImageBlur: number;
  backgroundImageDarkness: number;
  backgroundImageScale: number;
  backgroundImageX: number;
  backgroundImageY: number;
  autoScrollSpeed: number;
  barSize: BarSize;
  lastExportAt: string | null;
  backupSnoozedUntil: string | null;
};

export const MIN_AUTO_SCROLL_SPEED = 1;
export const MAX_AUTO_SCROLL_SPEED = 200;
export const AUTO_SCROLL_SPEED_STEP = 1;
export const AUTO_SCROLL_SLIDER_CURVE = 3;
export const BACKUP_REMINDER_DAYS = 30;
export const BACKUP_REMIND_LATER_DAYS = 3;
export const INITIAL_BACKUP_REMINDER_DELAY_DAYS = 7;

export const DEFAULT_SETTINGS: AppSettings = {
  keepAwake: true,
  defaultFontSize: 18,
  showPerformanceEditButton: true,
  showPerformanceSettingsButton: true,
  swipeMode: 'normal',
  highContrast: false,
  palette: 'stage',
  backgroundColor: null,
  backgroundGradient: 'none',
  backgroundImage: null,
  backgroundImageBlur: 0,
  backgroundImageDarkness: 0,
  backgroundImageScale: 100,
  backgroundImageX: 0,
  backgroundImageY: 0,
  autoScrollSpeed: 40,
  barSize: 60,
  lastExportAt: null,
  backupSnoozedUntil: null,
};

const PALETTE_IDS: string[] = ['stage', 'pretty', 'aqua', 'chill', 'beige', 'goth', 'forest', 'slate', 'clay', 'mono'];

// 'girlie' was renamed to 'pretty'.
function parsePalette(raw: string | undefined): PaletteId {
  const id = raw === 'girlie' ? 'pretty' : raw;
  return PALETTE_IDS.includes(id as string) ? (id as PaletteId) : DEFAULT_SETTINGS.palette;
}

export const SWIPE_DISTANCE: Record<Exclude<SwipeMode, 'off'>, number> = {
  normal: 60,
  firm: 140,
};

const SETTING_KEYS = {
  keepAwake: 'keep_awake',
  defaultFontSize: 'default_font_size',
  showPerformanceEditButton: 'show_performance_edit_button',
  showPerformanceSettingsButton: 'show_performance_settings_button',
  swipeMode: 'swipe_mode',
  highContrast: 'high_contrast',
  palette: 'palette',
  backgroundColor: 'background_color',
  backgroundGradient: 'background_gradient',
  backgroundImage: 'background_image',
  backgroundImageBlur: 'background_image_blur',
  backgroundImageDarkness: 'background_image_darkness',
  backgroundImageScale: 'background_image_scale',
  backgroundImageX: 'background_image_x',
  backgroundImageY: 'background_image_y',
  autoScrollSpeed: 'auto_scroll_speed',
  barSize: 'bar_size',
  lastExportAt: 'last_export_at',
  backupSnoozedUntil: 'backup_snoozed_until',
} as const;

export function settingStorageKey(key: keyof AppSettings) {
  return SETTING_KEYS[key];
}

export function clampAutoScrollSpeed(speed: number) {
  return Math.max(MIN_AUTO_SCROLL_SPEED, Math.min(MAX_AUTO_SCROLL_SPEED, speed));
}

export function clampBackgroundImagePosition(position: number) {
  return Math.round(Math.max(-100, Math.min(100, position)) * 10) / 10;
}

const parseBoolean = (raw: string | undefined, fallback: boolean) =>
  raw === 'true' ? true : raw === 'false' ? false : fallback;

const parseNumber = (raw: string | undefined, fallback: number, clamp: (n: number) => number) => {
  const value = raw === undefined ? NaN : Number(raw);
  return Number.isFinite(value) ? clamp(value) : fallback;
};

export function parseSettings(raw: Record<string, string>): AppSettings {
  const swipe = raw[SETTING_KEYS.swipeMode];
  const bar = raw[SETTING_KEYS.barSize];
  const lastExport = raw[SETTING_KEYS.lastExportAt];
  const snoozed = raw[SETTING_KEYS.backupSnoozedUntil];
  return {
    keepAwake: parseBoolean(raw[SETTING_KEYS.keepAwake], DEFAULT_SETTINGS.keepAwake),
    defaultFontSize: parseNumber(
      raw[SETTING_KEYS.defaultFontSize],
      DEFAULT_SETTINGS.defaultFontSize,
      clampFontSize,
    ),
    showPerformanceEditButton: parseBoolean(
      raw[SETTING_KEYS.showPerformanceEditButton],
      DEFAULT_SETTINGS.showPerformanceEditButton,
    ),
    showPerformanceSettingsButton: parseBoolean(
      raw[SETTING_KEYS.showPerformanceSettingsButton],
      DEFAULT_SETTINGS.showPerformanceSettingsButton,
    ),
    swipeMode: swipe === 'firm' || swipe === 'off' || swipe === 'normal' ? swipe : 'normal',
    highContrast: parseBoolean(raw[SETTING_KEYS.highContrast], DEFAULT_SETTINGS.highContrast),
    palette: parsePalette(raw[SETTING_KEYS.palette]),
    backgroundColor: isGroupImageBackground(raw[SETTING_KEYS.backgroundColor]) ? raw[SETTING_KEYS.backgroundColor] ?? null : null,
    backgroundGradient: (['dark', 'light', 'warm', 'cool'] as const).find((value) => value === raw[SETTING_KEYS.backgroundGradient]) ?? 'none',
    backgroundImage: isGroupImage(raw[SETTING_KEYS.backgroundImage]) ? raw[SETTING_KEYS.backgroundImage] : null,
    backgroundImageBlur: parseNumber(raw[SETTING_KEYS.backgroundImageBlur], 0, (value) => Math.round(Math.max(0, Math.min(15, value)))),
    backgroundImageDarkness: parseNumber(raw[SETTING_KEYS.backgroundImageDarkness], 0, (value) => Math.round(Math.max(0, Math.min(100, value)))),
    backgroundImageScale: parseNumber(raw[SETTING_KEYS.backgroundImageScale], 100, (value) => Math.round(Math.max(25, Math.min(Number.MAX_SAFE_INTEGER, value)))),
    backgroundImageX: parseNumber(raw[SETTING_KEYS.backgroundImageX], 0, clampBackgroundImagePosition),
    backgroundImageY: parseNumber(raw[SETTING_KEYS.backgroundImageY], 0, clampBackgroundImagePosition),
    autoScrollSpeed: parseNumber(
      raw[SETTING_KEYS.autoScrollSpeed],
      DEFAULT_SETTINGS.autoScrollSpeed,
      clampAutoScrollSpeed,
    ),
    barSize: parseNumber(bar, LEGACY_BAR_SIZES[bar ?? ''] ?? DEFAULT_SETTINGS.barSize, clampBarSize),
    lastExportAt: lastExport && !Number.isNaN(Date.parse(lastExport)) ? lastExport : null,
    backupSnoozedUntil: snoozed && !Number.isNaN(Date.parse(snoozed)) ? snoozed : null,
  };
}

export function serializeSetting<K extends keyof AppSettings>(
  key: K,
  value: AppSettings[K],
): string | null {
  return value === null ? null : String(value);
}

export function needsBackupReminder(
  lastExportAt: string | null,
  hasLibraryContent: boolean,
  snoozedUntil: string | null = null,
  now: Date = new Date(),
) {
  if (!hasLibraryContent) {
    return false;
  }
  if (snoozedUntil && now.getTime() < Date.parse(snoozedUntil)) {
    return false;
  }
  if (!lastExportAt) {
    return true;
  }
  const ageMs = now.getTime() - Date.parse(lastExportAt);
  return ageMs > BACKUP_REMINDER_DAYS * 24 * 60 * 60 * 1000;
}
