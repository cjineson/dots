import * as SQLite from 'expo-sqlite';

import { DEFAULT_TAG_SIZE, clampTagSize } from './fontSize';
import {
  parseSettings,
  serializeSetting,
  settingStorageKey,
  INITIAL_BACKUP_REMINDER_DELAY_DAYS,
} from './settings';
import type { AppSettings } from './settings';
import { restoreOmittedCues } from './setlistArchive';
import type { CueSource } from './setlistArchive';
import { UNGROUPED_SONGS_SETLIST_NAME } from './ungrouped';
import { parseStoredSongTags } from './songTags';
import { findVariantConflict } from './songCopy';
import { deriveNoteTitle } from './noteTitle';
import { makeId } from './uuid';
import { parseLibrarySnapshot } from './librarySnapshot';
import { isGroupImage, isGroupImageAlignment, isGroupImageBackground, isGroupImageDisplaySize, isGroupImageGradient, isGroupImageTint, isGroupImageFilter, isImageCrop, parseStoredImageCrop } from './groupDetails';
import type { LibrarySnapshot, SnapshotGroup, SnapshotItem, SnapshotSetlist, SnapshotSong } from './librarySnapshot';
import type {
  DashboardExpansionState,
  GroupDetails,
  ImportedLibrary,
  ImportedSetlist,
  Setlist,
  SetlistGroup,
  SetlistItem,
  SetlistWithSongs,
  Song,
  SongTag,
} from '../types';

const db = SQLite.openDatabaseSync('gigbox.db');

function readGroups(orderBy: string): SetlistGroup[] {
  return db.getAllSync<Omit<SetlistGroup, 'image_crop'> & { image_crop: string | null }>(
    `SELECT id, name, order_index, description, image, image_width, image_height, image_alignment, image_tint, image_gradient, image_background, image_crop, image_blur, image_darkness FROM setlist_groups ORDER BY ${orderBy}`,
  ).map((group) => ({ ...group, image_crop: parseStoredImageCrop(group.image_crop) }));
}

export function getLibrarySnapshot(): LibrarySnapshot {
  const groups: SnapshotGroup[] = readGroups('order_index, id');
  const songs = db.getAllSync<SnapshotSong>(
    'SELECT id, title, artist, notes_raw_text, font_size, cue_document, tags, group_id, sort_order, is_note FROM songs ORDER BY id',
  );
  const setlists = db.getAllSync<Omit<SnapshotSetlist, 'items'>>(
    'SELECT id, name, order_index, group_id, location, latitude, longitude, notes, date, time FROM setlists ORDER BY order_index, id',
  ).map((setlist) => ({
    ...setlist,
    items: db.getAllSync<SnapshotItem>(
      `SELECT 'song' AS kind, song_id AS id, sort_order, NULL AS duration_minutes
       FROM setlist_songs WHERE setlist_id = ?
       UNION ALL
       SELECT 'break' AS kind, id, sort_order, duration_minutes
       FROM setlist_breaks WHERE setlist_id = ?
       ORDER BY sort_order, id`,
      [setlist.id, setlist.id],
    ).map((item) => item.kind === 'song'
      ? { kind: 'song' as const, id: item.id, sort_order: item.sort_order }
      : item),
  }));
  const expansion = getDashboardExpansionState();
  return parseLibrarySnapshot(JSON.stringify({
    format: 'dots-library-snapshot', version: 2, exportedAt: new Date().toISOString(), groups, songs, setlists,
    preferences: {
      settings: getAppSettings(),
      themePreference: getThemePreference(),
      tagSize: getTagSize(),
      dashboardExpansion: {
        expandedSetlists: Object.fromEntries(Object.entries(expansion.expandedSetlists)
          .filter(([id]) => setlists.some((setlist) => setlist.id === id))),
        collapsedGroups: Object.fromEntries(Object.entries(expansion.collapsedGroups)
          .filter(([id]) => id === 'standalone-songs' || groups.some((group) => group.id === id))),
      },
    },
  }));
}

export function replaceLibrarySnapshot(snapshot: LibrarySnapshot, expected: LibrarySnapshot, applyPreferences = false): void {
  const validated = parseLibrarySnapshot(JSON.stringify(snapshot));
  db.withTransactionSync(() => {
    const current = getLibrarySnapshot();
    if (JSON.stringify({ ...current, exportedAt: '' }) !== JSON.stringify({ ...expected, exportedAt: '' })) {
      throw new Error('The library changed since the preview. Open the snapshot again to review it.');
    }
    db.execSync('DELETE FROM setlist_songs; DELETE FROM setlist_breaks; DELETE FROM setlists; DELETE FROM songs; DELETE FROM setlist_groups;');
    for (const group of validated.groups) {
      db.runSync('INSERT INTO setlist_groups (id, name, order_index, description, image, image_width, image_height, image_alignment, image_tint, image_gradient, image_background, image_crop, image_blur, image_darkness) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [group.id, group.name, group.order_index, group.description ?? null, group.image ?? null, group.image_width ?? null, group.image_height ?? null, group.image_alignment ?? null, group.image_tint ?? null, group.image_gradient ?? null, group.image_background ?? null, group.image_crop ? JSON.stringify(group.image_crop) : null, group.image_blur ?? null, group.image_darkness ?? null]);
    }
    for (const song of validated.songs) {
      db.runSync(
        'INSERT INTO songs (id, title, artist, notes_raw_text, font_size, cue_document, tags, group_id, sort_order, is_note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [song.id, song.title, song.artist ?? null, song.notes_raw_text, song.font_size, song.cue_document, song.tags, song.group_id, song.sort_order, song.is_note],
      );
    }
    for (const setlist of validated.setlists) {
      db.runSync(
        'INSERT INTO setlists (id, name, order_index, group_id, location, latitude, longitude, notes, date, time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [setlist.id, setlist.name, setlist.order_index, setlist.group_id, setlist.location, setlist.latitude, setlist.longitude, setlist.notes, setlist.date, setlist.time],
      );
      for (const item of setlist.items) {
        if (item.kind === 'song') {
          db.runSync('INSERT INTO setlist_songs (setlist_id, song_id, sort_order) VALUES (?, ?, ?)',
            [setlist.id, item.id, item.sort_order]);
        } else {
          db.runSync('INSERT INTO setlist_breaks (id, setlist_id, sort_order, duration_minutes) VALUES (?, ?, ?, ?)',
            [item.id, setlist.id, item.sort_order, item.duration_minutes]);
        }
      }
    }
    const preferences = applyPreferences ? validated.preferences : undefined;
    if (preferences) {
      for (const key of Object.keys(preferences.settings) as (keyof AppSettings)[]) {
        const value = preferences.settings[key];
        if (value !== undefined) saveAppSetting(key, value);
      }
      if (preferences.themePreference !== undefined) saveThemePreference(preferences.themePreference);
      if (preferences.tagSize !== undefined) saveTagSize(preferences.tagSize);
    }
    const expansion = preferences?.dashboardExpansion ?? getDashboardExpansionState();
    const setlistIds = new Set(validated.setlists.map(({ id }) => id));
    const groupIds = new Set(validated.groups.map(({ id }) => id));
    saveDashboardExpansionState({
      expandedSetlists: Object.fromEntries(Object.entries(expansion.expandedSetlists).filter(([id]) => setlistIds.has(id))),
      collapsedGroups: Object.fromEntries(Object.entries(expansion.collapsedGroups).filter(([id]) => id === 'standalone-songs' || groupIds.has(id))),
    });
  });
}

export function initializeDatabase(): void {
  db.execSync(`
    CREATE TABLE IF NOT EXISTS setlists (
      id TEXT PRIMARY KEY,
      name TEXT,
      order_index INTEGER,
      group_id TEXT
    );

    CREATE TABLE IF NOT EXISTS setlist_groups (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL COLLATE NOCASE UNIQUE,
      order_index INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS dashboard_preferences (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      expanded_setlists TEXT NOT NULL,
      collapsed_groups TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS songs (
      id TEXT PRIMARY KEY,
      title TEXT,
      notes_raw_text TEXT,
      font_size INTEGER NOT NULL DEFAULT 18,
      cue_document TEXT,
      tags TEXT
    );

    CREATE TABLE IF NOT EXISTS setlist_songs (
      setlist_id TEXT,
      song_id TEXT,
      sort_order INTEGER,
      PRIMARY KEY (setlist_id, song_id),
      FOREIGN KEY (setlist_id) REFERENCES setlists(id),
      FOREIGN KEY (song_id) REFERENCES songs(id)
    );

    CREATE TABLE IF NOT EXISTS setlist_breaks (
      id TEXT PRIMARY KEY,
      setlist_id TEXT NOT NULL,
      sort_order INTEGER NOT NULL,
      duration_minutes INTEGER,
      FOREIGN KEY (setlist_id) REFERENCES setlists(id)
    );
  `);

  db.execSync(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_migrations (
      key TEXT PRIMARY KEY NOT NULL
    );
  `);

  const songColumns = db.getAllSync<{ name: string }>('PRAGMA table_info(songs)');
  const groupColumns = db.getAllSync<{ name: string }>('PRAGMA table_info(setlist_groups)');
  for (const column of ['description', 'image', 'image_alignment', 'image_tint', 'image_gradient', 'image_background', 'image_crop']) {
    if (!groupColumns.some((existing) => existing.name === column)) {
      db.execSync(`ALTER TABLE setlist_groups ADD COLUMN ${column} TEXT`);
    }
  }
  for (const column of ['image_width', 'image_height', 'image_blur', 'image_darkness']) {
    if (!groupColumns.some((existing) => existing.name === column)) {
      db.execSync(`ALTER TABLE setlist_groups ADD COLUMN ${column} INTEGER`);
    }
  }
  if (!songColumns.some((column) => column.name === 'font_size')) {
    db.execSync('ALTER TABLE songs ADD COLUMN font_size INTEGER NOT NULL DEFAULT 18');
  }
  if (!songColumns.some((column) => column.name === 'cue_document')) {
    db.execSync('ALTER TABLE songs ADD COLUMN cue_document TEXT');
  }
  if (!songColumns.some((column) => column.name === 'tags')) {
    db.execSync('ALTER TABLE songs ADD COLUMN tags TEXT');
  }
  if (!songColumns.some((column) => column.name === 'artist')) {
    db.execSync('ALTER TABLE songs ADD COLUMN artist TEXT');
  }
  if (!songColumns.some((column) => column.name === 'group_id')) {
    db.execSync('ALTER TABLE songs ADD COLUMN group_id TEXT');
  }
  if (!songColumns.some((column) => column.name === 'sort_order')) {
    db.execSync('ALTER TABLE songs ADD COLUMN sort_order INTEGER');
  }
  if (!songColumns.some((column) => column.name === 'is_note')) {
    db.execSync('ALTER TABLE songs ADD COLUMN is_note INTEGER NOT NULL DEFAULT 0');
  }
  db.runSync("UPDATE songs SET title = '' WHERE is_note = 1 AND title LIKE 'untitled-%'");
  const setlistColumns = db.getAllSync<{ name: string }>('PRAGMA table_info(setlists)');
  for (const column of ['location', 'date', 'time', 'group_id']) {
    if (!setlistColumns.some((existing) => existing.name === column)) {
      db.execSync(`ALTER TABLE setlists ADD COLUMN ${column} TEXT`);
    }
  }
  if (!setlistColumns.some((existing) => existing.name === 'notes')) {
    db.execSync('ALTER TABLE setlists ADD COLUMN notes TEXT');
  }
  for (const column of ['latitude', 'longitude']) {
    if (!setlistColumns.some((existing) => existing.name === column)) {
      db.execSync(`ALTER TABLE setlists ADD COLUMN ${column} REAL`);
    }
  }

  migrateUngroupedSongsSetlist();
  assignStandaloneSongOrder();
}

// Standalone songs created before ordering existed get a stable alphabetical position.
function assignStandaloneSongOrder(): void {
  db.withTransactionSync(() => {
    const unordered = db.getAllSync<{ id: string }>(
      `SELECT id FROM songs
       WHERE sort_order IS NULL
         AND NOT EXISTS (SELECT 1 FROM setlist_songs WHERE setlist_songs.song_id = songs.id)
       ORDER BY title COLLATE NOCASE ASC`,
    );
    for (const song of unordered) {
      db.runSync('UPDATE songs SET sort_order = ? WHERE id = ?', [getNextStandaloneSongOrder(), song.id]);
    }
  });
}

function getNextStandaloneSongOrder(): number {
  const max = db.getFirstSync<{ maxOrder: number | null }>(
    'SELECT MAX(sort_order) as maxOrder FROM songs',
  );
  return (max?.maxOrder ?? -1) + 1;
}

function migrateUngroupedSongsSetlist(): void {
  db.withTransactionSync(() => {
    const migration = db.getFirstSync(
      "SELECT key FROM app_migrations WHERE key = 'standalone_songs_v1'",
    );
    if (migration) {
      return;
    }
    const legacySetlists = db.getAllSync<{ id: string }>(
      'SELECT id FROM setlists WHERE name = ? COLLATE NOCASE AND group_id IS NULL',
      [UNGROUPED_SONGS_SETLIST_NAME],
    );
    for (const setlist of legacySetlists) {
      db.runSync('DELETE FROM setlist_songs WHERE setlist_id = ?', [setlist.id]);
      db.runSync('DELETE FROM setlist_breaks WHERE setlist_id = ?', [setlist.id]);
      db.runSync('DELETE FROM setlists WHERE id = ?', [setlist.id]);
    }
    db.runSync("INSERT INTO app_migrations (key) VALUES ('standalone_songs_v1')");
  });
}

export function getSetlistGroups(): SetlistGroup[] {
  return readGroups('order_index ASC, name COLLATE NOCASE ASC');
}

// Never-exported libraries get a first reminder a week after first launch rather than immediately.
function seedBackupReminderDelay(): void {
  const row = db.getFirstSync<{ key: string }>(
    "SELECT key FROM app_settings WHERE key IN ('last_export_at', 'backup_snoozed_until') LIMIT 1",
  );
  if (!row) {
    saveAppSetting(
      'backupSnoozedUntil',
      new Date(Date.now() + INITIAL_BACKUP_REMINDER_DELAY_DAYS * 24 * 60 * 60 * 1000).toISOString(),
    );
  }
}

export function getAppSettings(): AppSettings {
  const initialized = db.getFirstSync<{ key: string }>(
    "SELECT key FROM app_migrations WHERE key = 'backup_reminder_initialized'",
  );
  if (!initialized) {
    seedBackupReminderDelay();
    db.runSync("INSERT INTO app_migrations (key) VALUES ('backup_reminder_initialized')");
  }
  const rows = db.getAllSync<{ key: string; value: string }>('SELECT key, value FROM app_settings');
  return parseSettings(Object.fromEntries(rows.map((row) => [row.key, row.value])));
}

export function saveAppSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]): void {
  const stored = serializeSetting(key, value);
  const storageKey = settingStorageKey(key);
  if (stored === null) {
    db.runSync('DELETE FROM app_settings WHERE key = ?', [storageKey]);
    return;
  }
  db.runSync(
    `INSERT INTO app_settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [storageKey, stored],
  );
}

export function resetAppSettings(): void {
  db.runSync('DELETE FROM app_settings');
  seedBackupReminderDelay();
}

export function clearAllLibraryData(): void {
  db.withTransactionSync(() => {
    for (const table of [
      'setlist_songs',
      'setlist_breaks',
      'setlists',
      'setlist_groups',
      'songs',
      'dashboard_preferences',
    ]) {
      db.runSync(`DELETE FROM ${table}`);
    }
  });
}

export function updateSetlistNotes(setlistId: string, notes: string): void {
  db.runSync('UPDATE setlists SET notes = ? WHERE id = ?', [notes.trim() ? notes : null, setlistId]);
}

export function getThemePreference(): 'system' | 'dark' | 'light' {
  const row = db.getFirstSync<{ value: string }>(
    "SELECT value FROM app_settings WHERE key = 'theme_preference'",
  );
  return row?.value === 'light' || row?.value === 'dark' || row?.value === 'system'
    ? row.value
    : 'dark';
}

export function saveThemePreference(preference: 'system' | 'dark' | 'light'): void {
  db.runSync(
    `INSERT INTO app_settings (key, value) VALUES ('theme_preference', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [preference],
  );
}

export function getTagSize(): number {
  const row = db.getFirstSync<{ value: string }>(
    "SELECT value FROM app_settings WHERE key = 'tag_size'",
  );
  const size = row ? Number(row.value) : NaN;
  return Number.isFinite(size) ? clampTagSize(size) : DEFAULT_TAG_SIZE;
}

export function saveTagSize(size: number): void {
  db.runSync(
    `INSERT INTO app_settings (key, value) VALUES ('tag_size', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [String(clampTagSize(size))],
  );
}

export function getDashboardExpansionState(): DashboardExpansionState {
  const row = db.getFirstSync<{
    expanded_setlists: string;
    collapsed_groups: string;
  }>('SELECT expanded_setlists, collapsed_groups FROM dashboard_preferences WHERE id = 1');
  if (!row) {
    return { expandedSetlists: {}, collapsedGroups: {} };
  }

  const parseExpandedIds = (json: string, field: string): Record<string, true> => {
    let value: unknown;
    try {
      value = JSON.parse(json);
    } catch {
      throw new Error(`Saved dashboard ${field} preferences are not valid JSON.`);
    }
    if (
      typeof value !== 'object' ||
      value === null ||
      Array.isArray(value) ||
      Object.values(value).some((expanded) => expanded !== true)
    ) {
      throw new Error(`Saved dashboard ${field} preferences are invalid.`);
    }
    return value as Record<string, true>;
  };

  return {
    expandedSetlists: parseExpandedIds(row.expanded_setlists, 'setlist expansion'),
    collapsedGroups: parseExpandedIds(row.collapsed_groups, 'group expansion'),
  };
}

export function saveDashboardExpansionState(state: DashboardExpansionState): void {
  db.runSync(
    `INSERT INTO dashboard_preferences (id, expanded_setlists, collapsed_groups)
     VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       expanded_setlists = excluded.expanded_setlists,
       collapsed_groups = excluded.collapsed_groups`,
    [JSON.stringify(state.expandedSetlists), JSON.stringify(state.collapsedGroups)],
  );
}

export function createSetlistGroup(name: string, details: GroupDetails = { description: null, image: null }): SetlistGroup {
  const cleanedName = name.trim();
  if (!cleanedName) {
    throw new Error('Group name cannot be empty.');
  }
  if (details.image !== null && !isGroupImage(details.image)) throw new Error('The group image is invalid or too large.');
  if (!isGroupImageDisplaySize(details.image_width) || !isGroupImageDisplaySize(details.image_height) || !isGroupImageAlignment(details.image_alignment) || !isGroupImageTint(details.image_tint) || !isGroupImageGradient(details.image_gradient) || !isGroupImageBackground(details.image_background) || !isImageCrop(details.image_crop) || details.image_crop && !details.image || !isGroupImageFilter(details.image_blur, 15) || !isGroupImageFilter(details.image_darkness, 100)) throw new Error('The group image display options are invalid.');
  const id = makeId();
  const orderIndex = db.getFirstSync<{ maxIndex: number | null }>(
    'SELECT MAX(order_index) AS maxIndex FROM setlist_groups',
  )?.maxIndex;
  db.runSync(
    'INSERT INTO setlist_groups (id, name, order_index, description, image, image_width, image_height, image_alignment, image_tint, image_gradient, image_background, image_crop, image_blur, image_darkness) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [id, cleanedName, (orderIndex ?? -1) + 1, details.description, details.image, details.image_width ?? null, details.image_height ?? null, details.image_alignment ?? null, details.image_tint ?? null, details.image_gradient ?? null, details.image_background ?? null, details.image_crop ? JSON.stringify(details.image_crop) : null, details.image_blur ?? null, details.image_darkness ?? null],
  );
  return { id, name: cleanedName, order_index: (orderIndex ?? -1) + 1, ...details };
}

export function updateSetlistGroup(groupId: string, name: string, details: GroupDetails): void {
  const cleanedName = name.trim();
  if (!cleanedName) {
    throw new Error('Group name cannot be empty.');
  }
  if (details.image !== null && !isGroupImage(details.image)) throw new Error('The group image is invalid or too large.');
  if (!isGroupImageDisplaySize(details.image_width) || !isGroupImageDisplaySize(details.image_height) || !isGroupImageAlignment(details.image_alignment) || !isGroupImageTint(details.image_tint) || !isGroupImageGradient(details.image_gradient) || !isGroupImageBackground(details.image_background) || !isImageCrop(details.image_crop) || details.image_crop && !details.image || !isGroupImageFilter(details.image_blur, 15) || !isGroupImageFilter(details.image_darkness, 100)) throw new Error('The group image display options are invalid.');
  const result = db.runSync(
    'UPDATE setlist_groups SET name = ?, description = ?, image = ?, image_width = ?, image_height = ?, image_alignment = ?, image_tint = ?, image_gradient = ?, image_background = ?, image_crop = ?, image_blur = ?, image_darkness = ? WHERE id = ?',
    [cleanedName, details.description, details.image, details.image_width ?? null, details.image_height ?? null, details.image_alignment ?? null, details.image_tint ?? null, details.image_gradient ?? null, details.image_background ?? null, details.image_crop ? JSON.stringify(details.image_crop) : null, details.image_blur ?? null, details.image_darkness ?? null, groupId],
  );
  if (result.changes === 0) {
    throw new Error('The group to update could not be found.');
  }
}

export function deleteSetlistGroup(groupId: string): void {
  db.withTransactionSync(() => {
    db.runSync('UPDATE setlists SET group_id = NULL WHERE group_id = ?', [groupId]);
    const groupSongs = db.getAllSync<{ id: string }>(
      'SELECT id FROM songs WHERE group_id = ? ORDER BY sort_order ASC',
      [groupId],
    );
    for (const song of groupSongs) {
      db.runSync('UPDATE songs SET group_id = NULL, sort_order = ? WHERE id = ?', [
        getNextStandaloneSongOrder(),
        song.id,
      ]);
    }
    const result = db.runSync('DELETE FROM setlist_groups WHERE id = ?', [groupId]);
    if (result.changes === 0) {
      throw new Error('The group to remove could not be found.');
    }
  });
}

export function createSetlist(name: string, groupId?: string | null): Setlist {
  const cleanedName = name.trim() || 'New Setlist';
  const id = makeId();
  const orderIndex = getTopSetlistOrderIndex();
  const resolvedGroupId = groupId ?? null;
  if (resolvedGroupId) {
    const group = db.getFirstSync('SELECT id FROM setlist_groups WHERE id = ?', [resolvedGroupId]);
    if (!group) {
      throw new Error('The group for this setlist could not be found.');
    }
  }

  db.runSync(
    'INSERT INTO setlists (id, name, order_index, group_id) VALUES (?, ?, ?, ?)',
    [id, cleanedName, orderIndex, resolvedGroupId],
  );

  return {
    id,
    name: cleanedName,
    order_index: orderIndex,
    ...(resolvedGroupId ? { group_id: resolvedGroupId } : {}),
  };
}

export function renameSetlist(
  setlistId: string,
  name: string,
  details: {
    location?: string;
    latitude?: number | null;
    longitude?: number | null;
    notes?: string;
    date?: string;
    time?: string;
    groupId?: string | null;
  } = {},
): void {
  const cleanedName = name.trim();
  if (!cleanedName) {
    throw new Error('Setlist name cannot be empty.');
  }
  if (details.groupId) {
    const group = db.getFirstSync('SELECT id FROM setlist_groups WHERE id = ?', [details.groupId]);
    if (!group) {
      throw new Error('The group for this setlist could not be found.');
    }
  }

  db.runSync(
    'UPDATE setlists SET name = ?, location = ?, latitude = ?, longitude = ?, notes = ?, date = ?, time = ?, group_id = ? WHERE id = ?',
    [
      cleanedName,
      details.location?.trim() || null,
      details.latitude ?? null,
      details.longitude ?? null,
      details.notes?.trim() ? details.notes : null,
      details.date?.trim() || null,
      details.time?.trim() || null,
      details.groupId ?? null,
      setlistId,
    ],
  );
}

export function deleteSetlist(setlistId: string): void {
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM setlist_songs WHERE setlist_id = ?', [setlistId]);
    db.runSync('DELETE FROM setlist_breaks WHERE setlist_id = ?', [setlistId]);
    db.runSync('DELETE FROM setlists WHERE id = ?', [setlistId]);
    deleteOrphanedNotes();
  });
}

// Notes only exist inside setlists, so one that loses its last setlist is removed.
function deleteOrphanedNotes(): void {
  db.runSync(
    'DELETE FROM songs WHERE is_note = 1 AND NOT EXISTS (SELECT 1 FROM setlist_songs WHERE setlist_songs.song_id = songs.id)',
  );
}

// Notes without their own title are named after their first line at read time.
function songTitleFields(
  isNote: boolean,
  storedTitle: string,
  notesRawText: string,
): Pick<Song, 'title' | 'title_derived'> {
  return isNote && !storedTitle.trim()
    ? { title: deriveNoteTitle(notesRawText), title_derived: true }
    : { title: storedTitle };
}

export function copySetlist(setlistId: string): Setlist {
  const source = db.getFirstSync('SELECT * FROM setlists WHERE id = ?', [setlistId]) as Setlist | null;
  if (!source) {
    throw new Error('The setlist to copy could not be found.');
  }

  const sourceSetlist = getSetlistsWithSongs().find((setlist) => setlist.id === setlistId);
  if (!sourceSetlist) {
    throw new Error('The setlist to copy could not be found.');
  }

  const copy: Setlist = {
    id: makeId(),
    name: `Copy of ${source.name}`,
    order_index: getTopSetlistOrderIndex(),
    location: source.location,
    latitude: source.latitude ?? undefined,
    longitude: source.longitude ?? undefined,
    notes: source.notes ?? undefined,
    date: source.date,
    time: source.time,
    group_id: source.group_id,
  };

  db.withTransactionSync(() => {
    db.runSync(
      'INSERT INTO setlists (id, name, order_index, location, latitude, longitude, notes, date, time, group_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        copy.id,
        copy.name,
        copy.order_index,
        copy.location ?? null,
        copy.latitude ?? null,
        copy.longitude ?? null,
        copy.notes ?? null,
        copy.date ?? null,
        copy.time ?? null,
        copy.group_id ?? null,
      ],
    );

    sourceSetlist.items.forEach((item, index) => {
      if (item.kind === 'song') {
        db.runSync(
          'INSERT INTO setlist_songs (setlist_id, song_id, sort_order) VALUES (?, ?, ?)',
          [copy.id, item.song.id, index],
        );
      } else {
        db.runSync(
          'INSERT INTO setlist_breaks (id, setlist_id, sort_order, duration_minutes) VALUES (?, ?, ?, ?)',
          [makeId(), copy.id, index, item.duration_minutes ?? null],
        );
      }
    });
  });

  return copy;
}

export function copySongToSetlist(
  songId: string,
  targetSetlistId: string,
  variantTag?: SongTag,
): Song {
  const source = getSongById(songId);
  if (!source) {
    throw new Error('The song to copy could not be found.');
  }

  const target = db.getFirstSync('SELECT id FROM setlists WHERE id = ?', [
    targetSetlistId,
  ]) as { id: string } | null;
  if (!target) {
    throw new Error('The destination setlist could not be found.');
  }

  const link = db.getFirstSync<{ sort_order: number }>(
    'SELECT sort_order FROM setlist_songs WHERE setlist_id = ? AND song_id = ?',
    [targetSetlistId, source.id],
  );
  if (link) {
    if (source.is_note) {
      return duplicateSongInSetlist(source, targetSetlistId, link.sort_order);
    }
    if (!variantTag) {
      throw new Error('This song is already in the setlist. Add a tag to make a separate version.');
    }
    return duplicateSongInSetlist(source, targetSetlistId, link.sort_order, variantTag);
  }

  if (!source.is_note) {
    assertNoVariantConflict(targetSetlistId, source.title, source.tags ?? [], source.id);
  }
  db.runSync(
    'INSERT INTO setlist_songs (setlist_id, song_id, sort_order) VALUES (?, ?, ?)',
    [targetSetlistId, source.id, getNextSortOrderForSetlist(targetSetlistId)],
  );
  return source;
}

// Songs in one setlist may share a title only if their tags differ (e.g. Piano vs Guitar).
function assertNoVariantConflict(
  setlistId: string,
  title: string,
  tags: SongTag[],
  ignoreSongId?: string,
): void {
  const rows = db.getAllSync<{ id: string; title: string; tags: string | null }>(
    `SELECT songs.id, songs.title, songs.tags FROM songs
     JOIN setlist_songs ON setlist_songs.song_id = songs.id
     WHERE setlist_songs.setlist_id = ?`,
    [setlistId],
  );
  const conflict = findVariantConflict(
    rows.map((row) => ({ id: row.id, title: row.title ?? '', tags: parseStoredSongTags(row.tags) })),
    title,
    tags,
    ignoreSongId,
  );
  if (conflict) {
    throw new Error(
      `This setlist already has "${conflict.title}" with the same tags. Give one a different tag (for example Piano or Guitar) to keep both.`,
    );
  }
}

// Duplicates a song already in the setlist as an independent version right after the original.
function duplicateSongInSetlist(
  source: Song,
  setlistId: string,
  afterSortOrder: number,
  variantTag?: SongTag,
): Song {
  let tags = source.tags ?? [];
  if (variantTag) {
    const label = variantTag.label.trim();
    if (!label) {
      throw new Error('Enter a tag so the new version can be told apart.');
    }
    if (!tags.some((tag) => tag.label.toLocaleLowerCase() === label.toLocaleLowerCase())) {
      tags = [...tags, { label, color: variantTag.color }];
    }
    assertNoVariantConflict(setlistId, source.title, tags);
  }

  const copy: Song = { ...source, id: makeId(), tags };
  db.withTransactionSync(() => {
    db.runSync(
      'UPDATE setlist_songs SET sort_order = sort_order + 1 WHERE setlist_id = ? AND sort_order > ?',
      [setlistId, afterSortOrder],
    );
    db.runSync(
      'UPDATE setlist_breaks SET sort_order = sort_order + 1 WHERE setlist_id = ? AND sort_order > ?',
      [setlistId, afterSortOrder],
    );
    db.runSync(
      'INSERT INTO songs (id, title, artist, notes_raw_text, font_size, cue_document, tags, is_note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [
        copy.id,
        copy.title_derived ? '' : copy.title,
        copy.artist ?? null,
        copy.notes_raw_text,
        copy.font_size ?? 18,
        copy.cue_document ?? null,
        JSON.stringify(tags),
        copy.is_note ? 1 : 0,
      ],
    );
    db.runSync(
      'INSERT INTO setlist_songs (setlist_id, song_id, sort_order) VALUES (?, ?, ?)',
      [setlistId, copy.id, afterSortOrder + 1],
    );
  });
  return copy;
}

export function getSetlistsWithSongs(): SetlistWithSongs[] {
  const setlists = db.getAllSync<Setlist & { group_name: string | null }>(
    `SELECT s.*, g.name AS group_name
     FROM setlists s
     LEFT JOIN setlist_groups g ON g.id = s.group_id
     ORDER BY s.order_index ASC, s.name COLLATE NOCASE ASC`,
  );

  return setlists.map((setlist) => {
    const rows = db.getAllSync<{
      kind: 'song' | 'break';
      id: string;
      sort_order: number;
      title: string | null;
      artist: string | null;
      notes_raw_text: string | null;
      font_size: number | null;
      cue_document: string | null;
      tags: string | null;
      is_note: number | null;
      duration_minutes: number | null;
    }>(
      `SELECT 'song' AS kind, s.id, ss.sort_order, s.title, s.artist, s.notes_raw_text,
              s.font_size, s.cue_document, s.tags, s.is_note, NULL AS duration_minutes
       FROM songs s
       INNER JOIN setlist_songs ss ON ss.song_id = s.id
       WHERE ss.setlist_id = ?
       UNION ALL
       SELECT 'break' AS kind, id, sort_order, NULL, NULL, NULL, NULL, NULL, NULL, NULL, duration_minutes
       FROM setlist_breaks
       WHERE setlist_id = ?
       ORDER BY sort_order ASC`,
      [setlist.id, setlist.id],
    );
    const items: SetlistItem[] = rows.map((row) => {
      if (row.kind === 'break') {
        return {
          kind: 'break',
          id: row.id,
          ...(row.duration_minutes !== null
            ? { duration_minutes: row.duration_minutes }
            : {}),
        };
      }

      if (row.title === null || row.notes_raw_text === null) {
        throw new Error(`Song ${row.id} in setlist "${setlist.name}" is incomplete.`);
      }
      return {
        kind: 'song',
        song: {
          id: row.id,
          ...songTitleFields(row.is_note === 1, row.title, row.notes_raw_text),
          artist: row.artist ?? undefined,
          notes_raw_text: row.notes_raw_text,
          font_size: row.font_size ?? undefined,
          cue_document: row.cue_document ?? undefined,
          tags: parseStoredSongTags(row.tags),
          ...(row.is_note ? { is_note: true } : {}),
        },
      };
    });

    return {
      ...setlist,
      location: setlist.location ?? undefined,
      latitude: setlist.latitude ?? undefined,
      longitude: setlist.longitude ?? undefined,
      notes: setlist.notes ?? undefined,
      date: setlist.date ?? undefined,
      time: setlist.time ?? undefined,
      group_id: setlist.group_id ?? undefined,
      group_name: setlist.group_name ?? undefined,
      songs: items.flatMap((item) => item.kind === 'song' ? [item.song] : []),
      items,
    };
  });
}

export function getStandaloneSongs(): Song[] {
  const rows = db.getAllSync<{
    id: string;
    title: string | null;
    artist: string | null;
    notes_raw_text: string | null;
    font_size: number | null;
    cue_document: string | null;
    tags: string | null;
    group_id: string | null;
  }>(
    `SELECT songs.*
     FROM songs
     WHERE NOT EXISTS (
       SELECT 1 FROM setlist_songs WHERE setlist_songs.song_id = songs.id
     ) AND songs.is_note = 0
     ORDER BY songs.sort_order IS NULL, songs.sort_order ASC, songs.title COLLATE NOCASE ASC`,
  );
  return rows.map((row) => ({
    id: row.id,
    group_id: row.group_id,
    title: row.title ?? 'Untitled Song',
    artist: row.artist ?? undefined,
    notes_raw_text: row.notes_raw_text ?? '',
    font_size: row.font_size ?? undefined,
    cue_document: row.cue_document ?? undefined,
    tags: parseStoredSongTags(row.tags),
  }));
}

export function createBreakForSetlist(
  setlistId: string,
  durationMinutes?: number,
): void {
  if (
    durationMinutes !== undefined &&
    (!Number.isSafeInteger(durationMinutes) || durationMinutes < 1)
  ) {
    throw new Error('Break duration must be a positive whole number of minutes.');
  }
  const setlist = db.getFirstSync('SELECT id FROM setlists WHERE id = ?', [setlistId]);
  if (!setlist) {
    throw new Error('The setlist to add a break to could not be found.');
  }
  db.runSync(
    'INSERT INTO setlist_breaks (id, setlist_id, sort_order, duration_minutes) VALUES (?, ?, ?, ?)',
    [
      makeId(),
      setlistId,
      getNextSortOrderForSetlist(setlistId),
      durationMinutes ?? null,
    ],
  );
}

export function deleteSongFromSetlist(setlistId: string, songId: string): void {
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM setlist_songs WHERE setlist_id = ? AND song_id = ?', [
      setlistId,
      songId,
    ]);
    const remaining = db.getFirstSync('SELECT 1 FROM setlist_songs WHERE song_id = ?', [songId]);
    if (!remaining) {
      const isNote = db.getFirstSync('SELECT 1 FROM songs WHERE id = ? AND is_note = 1', [songId]);
      if (isNote) {
        db.runSync('DELETE FROM songs WHERE id = ?', [songId]);
        return;
      }
      // A song leaving its last setlist becomes an ungrouped song at the bottom of the list.
      db.runSync('UPDATE songs SET group_id = NULL, sort_order = ? WHERE id = ?', [
        getNextStandaloneSongOrder(),
        songId,
      ]);
    }
  });
}

export function deleteSongPermanently(songId: string): void {
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM setlist_songs WHERE song_id = ?', [songId]);
    db.runSync('DELETE FROM songs WHERE id = ?', [songId]);
  });
}

export function deleteBreakFromSetlist(setlistId: string, breakId: string): void {
  db.runSync('DELETE FROM setlist_breaks WHERE setlist_id = ? AND id = ?', [
    setlistId,
    breakId,
  ]);
}

export function getSongById(songId: string): Song | null {
  const row = db.getFirstSync<{
    id: string;
    title: string;
    artist: string | null;
    notes_raw_text: string;
    font_size: number | null;
    cue_document: string | null;
    tags: string | null;
    is_note: number | null;
  }>('SELECT * FROM songs WHERE id = ?', [songId]);
  return row
    ? {
        id: row.id,
        ...songTitleFields(row.is_note === 1, row.title, row.notes_raw_text),
        artist: row.artist ?? undefined,
        notes_raw_text: row.notes_raw_text,
        font_size: row.font_size ?? undefined,
        cue_document: row.cue_document ?? undefined,
        tags: parseStoredSongTags(row.tags),
        ...(row.is_note ? { is_note: true } : {}),
      }
    : null;
}

export function saveSongForSetlist({
  setlistId,
  groupId,
  songId,
  title,
  artist,
  notes_raw_text,
  cue_document,
  tags,
  font_size,
  is_note,
}: {
  setlistId?: string;
  groupId?: string | null;
  songId?: string;
  font_size?: number;
  is_note?: boolean;
  title: string;
  artist?: string;
  notes_raw_text: string;
  cue_document: string;
  tags: Song['tags'];
}): Song {
  const id = songId ?? makeId();
  const existing = getSongById(id);
  const isNote = existing ? existing.is_note === true : is_note === true;
  if (isNote && !setlistId && !existing) {
    throw new Error('A note must be added to a setlist.');
  }
  const cleanedTitle = isNote ? title.trim() : title.trim() || 'Untitled Song';
  const cleanedArtist = isNote ? null : artist?.trim() || null;

  if (setlistId && !isNote) {
    assertNoVariantConflict(setlistId, cleanedTitle, tags ?? [], id);
  }

  if (existing) {
    db.runSync('UPDATE songs SET title = ?, artist = ?, notes_raw_text = ?, cue_document = ?, tags = ? WHERE id = ?', [
      cleanedTitle,
      cleanedArtist,
      notes_raw_text,
      cue_document,
      JSON.stringify(tags ?? []),
      id,
    ]);
  } else {
    if (!setlistId && groupId) {
      const group = db.getFirstSync('SELECT id FROM setlist_groups WHERE id = ?', [groupId]);
      if (!group) {
        throw new Error('The group for this song could not be found.');
      }
    }
    db.runSync(
      'INSERT INTO songs (id, title, artist, notes_raw_text, cue_document, tags, font_size, group_id, sort_order, is_note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        id,
        cleanedTitle,
        cleanedArtist,
        notes_raw_text,
        cue_document,
        JSON.stringify(tags ?? []),
        font_size ?? 18,
        setlistId ? null : groupId ?? null,
        setlistId ? null : getNextStandaloneSongOrder(),
        isNote ? 1 : 0,
      ],
    );
  }

  if (setlistId) {
    db.runSync(
      'INSERT OR IGNORE INTO setlist_songs (setlist_id, song_id, sort_order) VALUES (?, ?, ?)',
      [setlistId, id, getNextSortOrderForSetlist(setlistId)],
    );
  }

  return {
    id,
    ...songTitleFields(isNote, cleanedTitle, notes_raw_text),
    artist: cleanedArtist ?? undefined,
    notes_raw_text,
    cue_document,
    tags: tags ?? [],
    ...(isNote ? { is_note: true } : {}),
  };
}

export function reorderItemsForSetlist(setlistId: string, items: SetlistItem[]): void {
  db.withTransactionSync(() => {
    items.forEach((item, index) => {
      if (item.kind === 'song') {
        db.runSync(
          'UPDATE setlist_songs SET sort_order = ? WHERE setlist_id = ? AND song_id = ?',
          [index, setlistId, item.song.id],
        );
      } else {
        db.runSync(
          'UPDATE setlist_breaks SET sort_order = ? WHERE setlist_id = ? AND id = ?',
          [index, setlistId, item.id],
        );
      }
    });
  });
}

export type ImportMode = 'copy' | 'replace';

type ImportedItem = ImportedSetlist['items'][number];

function insertImportedItem(setlistId: string, item: ImportedItem, sortOrder: number): void {
  if (item.type === 'song') {
    const songId = makeId();
    const isNote = item.note === true;
    db.runSync(
      'INSERT INTO songs (id, title, artist, notes_raw_text, font_size, cue_document, tags, is_note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [
        songId,
        item.title.trim() || (isNote ? '' : 'Untitled Song'),
        item.artist?.trim() || null,
        item.notes_raw_text,
        item.font_size ?? 18,
        item.cue_document ? JSON.stringify(item.cue_document) : null,
        JSON.stringify(item.tags ?? []),
        isNote ? 1 : 0,
      ],
    );
    db.runSync(
      'INSERT INTO setlist_songs (setlist_id, song_id, sort_order) VALUES (?, ?, ?)',
      [setlistId, songId, sortOrder],
    );
  } else {
    db.runSync(
      'INSERT INTO setlist_breaks (id, setlist_id, sort_order, duration_minutes) VALUES (?, ?, ?, ?)',
      [makeId(), setlistId, sortOrder, item.duration_minutes ?? null],
    );
  }

}

function insertImportedStandaloneSong(song: NonNullable<ImportedLibrary['songs']>[number]): void {
  db.runSync(
    'INSERT INTO songs (id, title, artist, notes_raw_text, font_size, cue_document, tags, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [
      makeId(),
      song.title.trim() || 'Untitled Song',
      song.artist?.trim() || null,
      song.notes_raw_text,
      song.font_size ?? 18,
      song.cue_document ? JSON.stringify(song.cue_document) : null,
      JSON.stringify(song.tags ?? []),
      getNextStandaloneSongOrder(),
    ],
  );
}

function setlistHeaderValues(setlist: ImportedSetlist) {
  return [
    setlist.name.trim(),
    setlist.location?.trim() || null,
    setlist.latitude ?? null,
    setlist.longitude ?? null,
    setlist.notes?.trim() ? setlist.notes : null,
    setlist.date?.trim() || null,
    setlist.time?.trim() || null,
  ];
}

// Updates the songs whose titles match and appends the rest, leaving other songs untouched.
function mergePartialSetlist(setlistId: string, setlist: ImportedSetlist, keepCues: boolean): void {
  const existing = db.getAllSync<{
    id: string;
    title: string;
    notes_raw_text: string;
    cue_document: string | null;
    tags: string | null;
    is_note: number;
  }>(
    `SELECT songs.id, songs.title, songs.notes_raw_text, songs.cue_document, songs.tags, songs.is_note FROM songs
     JOIN setlist_songs ON setlist_songs.song_id = songs.id
     WHERE setlist_songs.setlist_id = ?`,
    [setlistId],
  );
  const claimed = new Set<string>();
  let nextSort = (db.getFirstSync<{ maxSort: number | null }>(
    `SELECT MAX(sort_order) AS maxSort FROM (
       SELECT sort_order FROM setlist_songs WHERE setlist_id = ?
       UNION ALL SELECT sort_order FROM setlist_breaks WHERE setlist_id = ?
     )`,
    [setlistId, setlistId],
  )?.maxSort ?? -1) + 1;
  for (const item of setlist.items) {
    if (item.type !== 'song') {
      continue;
    }
    const title = item.title.trim().toLocaleLowerCase();
    const match = existing.find(
      (song) =>
        !claimed.has(song.id) &&
        (song.is_note === 1) === (item.note === true) &&
        (item.note !== true || title !== '') &&
        (song.title ?? '').trim().toLocaleLowerCase() === title,
    );
    if (!match) {
      insertImportedItem(setlistId, item, nextSort++);
      continue;
    }
    claimed.add(match.id);
    db.runSync(
      'UPDATE songs SET title = ?, artist = ?, notes_raw_text = ?, font_size = ?, cue_document = ?, tags = ? WHERE id = ?',
      [
        item.title.trim() || 'Untitled Song',
        item.artist?.trim() || null,
        keepCues ? match.notes_raw_text : item.notes_raw_text,
        item.font_size ?? 18,
        keepCues
          ? match.cue_document
          : item.cue_document ? JSON.stringify(item.cue_document) : null,
        keepCues ? match.tags ?? '[]' : JSON.stringify(item.tags ?? []),
        match.id,
      ],
    );
  }
}

export function importSetlists(library: ImportedLibrary, mode: ImportMode = 'copy'): void {
  db.withTransactionSync(() => {
    const standaloneImports = [...(library.songs ?? [])];
    let nextSetlistOrderIndex = getNextSetlistOrderIndex();
    const knownGroups = new Map(
      getSetlistGroups().map((group) => [group.name.toLocaleLowerCase(), group.id]),
    );
    const nextGroupOrder = db.getFirstSync<{ maxIndex: number | null }>(
      'SELECT MAX(order_index) AS maxIndex FROM setlist_groups',
    )?.maxIndex;
    let nextGroupOrderIndex = (nextGroupOrder ?? -1) + 1;
    for (const groupName of library.groups) {
      const normalizedName = groupName.toLocaleLowerCase();
      if (!knownGroups.has(normalizedName)) {
        const groupId = makeId();
        const details = library.groupDetails?.find((item) => item.name.toLocaleLowerCase() === normalizedName);
        db.runSync(
          'INSERT INTO setlist_groups (id, name, order_index, description, image, image_width, image_height, image_alignment, image_tint, image_gradient, image_background, image_crop, image_blur, image_darkness) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [groupId, groupName.trim(), nextGroupOrderIndex++, details?.description ?? null, details?.image ?? null, details?.image_width ?? null, details?.image_height ?? null, details?.image_alignment ?? null, details?.image_tint ?? null, details?.image_gradient ?? null, details?.image_background ?? null, details?.image_crop ? JSON.stringify(details.image_crop) : null, details?.image_blur ?? null, details?.image_darkness ?? null],
        );
        knownGroups.set(normalizedName, groupId);
      }
    }

    for (const setlist of library.setlists) {
      if (
        setlist.name.trim().toLocaleLowerCase() === UNGROUPED_SONGS_SETLIST_NAME.toLocaleLowerCase() &&
        setlist.group === null &&
        setlist.items.every((item) => item.type === 'song')
      ) {
        standaloneImports.push(...setlist.items.filter((item) => item.type === 'song'));
        continue;
      }

      const groupId =
        setlist.group === null
          ? null
          : knownGroups.get(setlist.group.toLocaleLowerCase());
      if (setlist.group !== null && !groupId) {
        throw new Error(`Group "${setlist.group}" for setlist "${setlist.name}" is missing.`);
      }

      const existingId = mode === 'replace'
        ? db.getFirstSync<{ id: string }>(
            `SELECT id FROM setlists
             WHERE LOWER(TRIM(name)) = ? AND COALESCE(group_id, '') = ?
             ORDER BY order_index LIMIT 1`,
            [setlist.name.trim().toLocaleLowerCase(), groupId ?? ''],
          )?.id
        : undefined;

      if (existingId && setlist.partial) {
        mergePartialSetlist(existingId, setlist, library.cuesOmitted === true);
        continue;
      }

      let setlistId = existingId;
      let cueSources: CueSource[] = [];
      if (existingId) {
        if (library.cuesOmitted) {
          cueSources = db.getAllSync<CueSource>(
            `SELECT songs.title, songs.notes_raw_text, songs.cue_document, songs.tags FROM songs
             JOIN setlist_songs ON setlist_songs.song_id = songs.id
             WHERE setlist_songs.setlist_id = ?`,
            [existingId],
          );
        }
        db.runSync(
          'UPDATE setlists SET name = ?, location = ?, latitude = ?, longitude = ?, notes = ?, date = ?, time = ? WHERE id = ?',
          [...setlistHeaderValues(setlist), existingId],
        );
        db.runSync(
          'DELETE FROM songs WHERE id IN (SELECT song_id FROM setlist_songs WHERE setlist_id = ?)',
          [existingId],
        );
        db.runSync('DELETE FROM setlist_songs WHERE setlist_id = ?', [existingId]);
        db.runSync('DELETE FROM setlist_breaks WHERE setlist_id = ?', [existingId]);
      } else {
        setlistId = makeId();
        db.runSync(
          'INSERT INTO setlists (name, location, latitude, longitude, notes, date, time, id, order_index, group_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [...setlistHeaderValues(setlist), setlistId, nextSetlistOrderIndex++, groupId ?? null],
        );
      }

      const usedCueSources = new Set<CueSource>();
      setlist.items.forEach((item, index) =>
        insertImportedItem(
          setlistId as string,
          item.type === 'song' && library.cuesOmitted
            ? restoreOmittedCues(item, cueSources, usedCueSources)
            : item,
          index,
        ),
      );
    }

    const claimedStandaloneIds = new Set<string>();
    const existingStandaloneSongs = getStandaloneSongs();
    for (const song of standaloneImports) {
      const existing = mode === 'replace'
        ? existingStandaloneSongs.find(
            (candidate) =>
              !claimedStandaloneIds.has(candidate.id) &&
              candidate.title.trim().toLocaleLowerCase() === song.title.trim().toLocaleLowerCase(),
          )
        : undefined;
      if (!existing) {
        insertImportedStandaloneSong(song);
        continue;
      }
      claimedStandaloneIds.add(existing.id);
      db.runSync(
        'UPDATE songs SET title = ?, artist = ?, notes_raw_text = ?, font_size = ?, cue_document = ?, tags = ? WHERE id = ?',
        [
          song.title.trim() || 'Untitled Song',
          song.artist?.trim() || null,
          library.cuesOmitted ? existing.notes_raw_text : song.notes_raw_text,
          song.font_size ?? 18,
          library.cuesOmitted
            ? existing.cue_document ?? null
            : song.cue_document ? JSON.stringify(song.cue_document) : null,
          library.cuesOmitted
            ? JSON.stringify(existing.tags ?? [])
            : JSON.stringify(song.tags ?? []),
          existing.id,
        ],
      );
    }
  });
}

export function resetAllSongFontSizes(): void {
  const rows = db.getAllSync<{ id: string; cue_document: string | null }>(
    'SELECT id, cue_document FROM songs',
  );
  db.withTransactionSync(() => {
    db.runSync('UPDATE songs SET font_size = 18');
    rows.forEach((row) => {
      if (!row.cue_document) return;
      try {
        const parsed = JSON.parse(row.cue_document) as { blocks?: Record<string, unknown>[] };
        if (!Array.isArray(parsed.blocks)) return;
        const blocks = parsed.blocks.map(({ font_size: _unused, ...rest }) => rest);
        db.runSync('UPDATE songs SET cue_document = ? WHERE id = ?', [
          JSON.stringify({ ...parsed, blocks }),
          row.id,
        ]);
      } catch {
        // Leave unparseable documents untouched.
      }
    });
  });
}

export function updateSongFontSize(songId: string, fontSize: number): void {
  db.runSync('UPDATE songs SET font_size = ? WHERE id = ?', [fontSize, songId]);
}

export function updateSongCueContent(
  songId: string,
  notesRawText: string,
  cueDocument: string,
  tags?: SongTag[],
): void {
  db.withTransactionSync(() => {
    if (tags) {
      const song = db.getFirstSync<{ title: string | null }>('SELECT title FROM songs WHERE id = ?', [songId]);
      if (!song) {
        throw new Error('This song no longer exists.');
      }
      const setlistIds = db.getAllSync<{ setlist_id: string }>(
        'SELECT setlist_id FROM setlist_songs WHERE song_id = ?',
        [songId],
      );
      for (const { setlist_id } of setlistIds) {
        assertNoVariantConflict(setlist_id, song.title ?? '', tags, songId);
      }
    }
    const result = tags
      ? db.runSync(
          'UPDATE songs SET notes_raw_text = ?, cue_document = ?, tags = ? WHERE id = ?',
          [notesRawText, cueDocument, JSON.stringify(tags), songId],
        )
      : db.runSync(
          'UPDATE songs SET notes_raw_text = ?, cue_document = ? WHERE id = ?',
          [notesRawText, cueDocument, songId],
        );
    if (result.changes === 0) {
      throw new Error('This song no longer exists.');
    }
  });
}

function getNextSetlistOrderIndex(): number {
  const max = db.getFirstSync('SELECT MAX(order_index) as maxIndex FROM setlists') as { maxIndex: number | null } | null;
  return (max?.maxIndex ?? -1) + 1;
}

function getTopSetlistOrderIndex(): number {
  const min = db.getFirstSync('SELECT MIN(order_index) as minIndex FROM setlists') as { minIndex: number | null } | null;
  return min?.minIndex === null || min?.minIndex === undefined ? 0 : min.minIndex - 1;
}

export function reorderSetlistSiblings(orderedIds: string[]): void {
  db.withTransactionSync(() => {
    const rows = db.getAllSync<{ id: string }>(
      'SELECT id FROM setlists ORDER BY order_index ASC, name COLLATE NOCASE ASC',
    );
    const ids = new Set(orderedIds);
    if (ids.size !== orderedIds.length || orderedIds.some((id) => !rows.some((row) => row.id === id))) {
      throw new Error('The setlists to reorder could not be found.');
    }
    // Siblings keep the slots they already occupy; only their order among those slots changes.
    const queue = [...orderedIds];
    const result = rows.map((row) => (ids.has(row.id) ? queue.shift() as string : row.id));
    result.forEach((id, index) => {
      db.runSync('UPDATE setlists SET order_index = ? WHERE id = ?', [index, id]);
    });
  });
}

export function reorderStandaloneSongs(orderedIds: string[]): void {
  db.withTransactionSync(() => {
    const rows = db.getAllSync<{ id: string }>(
      `SELECT id FROM songs
       WHERE NOT EXISTS (SELECT 1 FROM setlist_songs WHERE setlist_songs.song_id = songs.id)
       ORDER BY sort_order IS NULL, sort_order ASC, title COLLATE NOCASE ASC`,
    );
    const ids = new Set(orderedIds);
    if (ids.size !== orderedIds.length || orderedIds.some((id) => !rows.some((row) => row.id === id))) {
      throw new Error('The songs to reorder could not be found.');
    }
    // Siblings keep the slots they already occupy; only their order among those slots changes.
    const queue = [...orderedIds];
    const result = rows.map((row) => (ids.has(row.id) ? queue.shift() as string : row.id));
    result.forEach((id, index) => {
      db.runSync('UPDATE songs SET sort_order = ? WHERE id = ?', [index, id]);
    });
  });
}

function getNextSortOrderForSetlist(setlistId: string): number {
  const max = db.getFirstSync(
    `SELECT MAX(sort_order) as maxOrder FROM (
       SELECT sort_order FROM setlist_songs WHERE setlist_id = ?
       UNION ALL
       SELECT sort_order FROM setlist_breaks WHERE setlist_id = ?
     )`,
    [setlistId, setlistId],
  ) as { maxOrder: number | null } | null;

  return (max?.maxOrder ?? -1) + 1;
}

export { db };
