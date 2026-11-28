import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DEFAULT_SETTINGS,
  needsBackupReminder,
  parseSettings,
  serializeSetting,
  settingStorageKey,
} from './settings';

test('parseSettings returns defaults for empty or invalid values', () => {
  assert.deepEqual(parseSettings({}), DEFAULT_SETTINGS);
  assert.deepEqual(
    parseSettings({
      keep_awake: 'maybe',
      default_font_size: 'abc',
      swipe_mode: 'sideways',
      auto_scroll_speed: 'NaN',
      last_export_at: 'yesterday',
      show_performance_edit_button: 'invalid',
      show_performance_settings_button: 'invalid',
    }),
    DEFAULT_SETTINGS,
  );
});

test('parseSettings reads and clamps stored values', () => {
  const parsed = parseSettings({
    keep_awake: 'false',
    default_font_size: '500',
    show_performance_edit_button: 'false',
    show_performance_settings_button: 'true',
    swipe_mode: 'firm',
    high_contrast: 'true',
    palette: 'goth',
    auto_scroll_speed: '0',
    bar_size: 'xxs',
    last_export_at: '2026-01-02T03:04:05.000Z',
  });
  assert.equal(parsed.keepAwake, false);
  assert.equal(parsed.defaultFontSize, 128);
  assert.equal(parsed.showPerformanceEditButton, false);
  assert.equal(parsed.showPerformanceSettingsButton, true);
  assert.equal(parsed.swipeMode, 'firm');
  assert.equal(parsed.highContrast, true);
  assert.equal(parsed.palette, 'goth');
  assert.equal(parseSettings({ palette: 'neon' }).palette, 'stage');
  assert.equal(parsed.autoScrollSpeed, 1);
  assert.equal(parsed.barSize, 24);
  assert.equal(parseSettings({ bar_size: 'huge' }).barSize, 92);
  assert.equal(parseSettings({ bar_size: 'normal' }).barSize, 60);
  assert.equal(parseSettings({ bar_size: 'tiny' }).barSize, 60);
  assert.equal(parseSettings({ bar_size: '70' }).barSize, 70);
  assert.equal(parseSettings({ bar_size: '500' }).barSize, 92);
  assert.equal(parsed.lastExportAt, '2026-01-02T03:04:05.000Z');
});

test('serializeSetting stringifies values and keeps null as null', () => {
  assert.equal(serializeSetting('keepAwake', true), 'true');
  assert.equal(serializeSetting('autoScrollSpeed', 50), '50');
  assert.equal(serializeSetting('lastExportAt', null), null);
  assert.equal(settingStorageKey('showPerformanceEditButton'), 'show_performance_edit_button');
  assert.equal(
    settingStorageKey('showPerformanceSettingsButton'),
    'show_performance_settings_button',
  );
});

test('app background settings round-trip and reject invalid stored values', () => {
  const image = 'data:image/png;base64,AAAA';
  const parsed = parseSettings({
    background_color: '#AABBCC',
    background_gradient: 'warm',
    background_image: image,
    background_image_blur: '6',
    background_image_darkness: '40',
    background_image_scale: '135',
    background_image_x: '-12.5',
    background_image_y: '30',
  });
  assert.equal(parsed.backgroundColor, '#AABBCC');
  assert.equal(parsed.backgroundGradient, 'warm');
  assert.equal(parsed.backgroundImage, image);
  assert.equal(parsed.backgroundImageBlur, 6);
  assert.equal(parsed.backgroundImageDarkness, 40);
  assert.equal(serializeSetting('backgroundImageBlur', parsed.backgroundImageBlur), '6');
  assert.equal(serializeSetting('backgroundImageDarkness', parsed.backgroundImageDarkness), '40');
  assert.equal(parseSettings({ background_image_blur: '99', background_image_darkness: '-10' }).backgroundImageBlur, 15);
  assert.equal(parseSettings({ background_image_blur: '99', background_image_darkness: '-10' }).backgroundImageDarkness, 0);
  assert.equal(parseSettings({ background_image_blur: 'invalid', background_image_darkness: '999' }).backgroundImageBlur, 0);
  assert.equal(parseSettings({ background_image_blur: 'invalid', background_image_darkness: '999' }).backgroundImageDarkness, 100);
  assert.equal(parsed.backgroundImageScale, 135);
  assert.equal(parsed.backgroundImageX, -12.5);
  assert.equal(parsed.backgroundImageY, 30);
  assert.equal(serializeSetting('backgroundImageX', parsed.backgroundImageX), '-12.5');
  assert.equal(parseSettings({ background_image_x: '-300', background_image_y: '101' }).backgroundImageX, -100);
  assert.equal(parseSettings({ background_image_x: '-300', background_image_y: '101' }).backgroundImageY, 100);
  assert.equal(parseSettings({ background_image_x: 'invalid' }).backgroundImageX, 0);
  assert.equal(serializeSetting('backgroundImageScale', parsed.backgroundImageScale), '135');
  assert.equal(parseSettings({ background_image_scale: '500' }).backgroundImageScale, 500);
  assert.equal(parseSettings({ background_image_scale: '-1' }).backgroundImageScale, 25);
  assert.equal(parseSettings({ background_image_scale: 'invalid' }).backgroundImageScale, 100);
  assert.equal(serializeSetting('backgroundImage', image), image);
  assert.equal(serializeSetting('backgroundColor', null), null);
  const invalid = parseSettings({ background_color: 'red', background_gradient: 'invalid', background_image: 'file:///tmp/image.png' });
  assert.equal(invalid.backgroundColor, null);
  assert.equal(invalid.backgroundGradient, 'none');
  assert.equal(invalid.backgroundImage, null);
});

test('needsBackupReminder only applies when there are setlists and the backup is old', () => {
  const now = new Date('2026-03-01T00:00:00.000Z');
  assert.equal(needsBackupReminder(null, false, null, now), false);
  assert.equal(needsBackupReminder(null, true, null, now), true);
  assert.equal(needsBackupReminder('2026-02-20T00:00:00.000Z', true, null, now), false);
  assert.equal(needsBackupReminder('2026-01-01T00:00:00.000Z', true, null, now), true);
  assert.equal(needsBackupReminder(null, true, '2026-03-02T00:00:00.000Z', now), false);
  assert.equal(needsBackupReminder(null, true, '2026-02-28T00:00:00.000Z', now), true);
});
