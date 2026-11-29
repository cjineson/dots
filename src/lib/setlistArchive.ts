import type {
  CueDocument,
  ArchiveSong,
  ImportedLibrary,
  ImportedSetlist,
  SetlistArchive,
  SetlistGroup,
  SetlistItem,
  SetlistWithSongs,
  Song,
  SongTag,
} from '../types';
import { parseCueDocument, validateCueDocument } from './cueDocument';
import { MAX_FONT_SIZE, MIN_FONT_SIZE } from './fontSize';
import { parseStoredSongTags, validateSongTags } from './songTags';
import { isGroupImage, isGroupImageAlignment, isGroupImageBackground, isGroupImageDisplaySize, isGroupImageGradient, isGroupImageTint, isGroupImageFilter, isImageCrop } from './groupDetails';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function exportSong(song: Song, includeCues: boolean): ArchiveSong {
  return {
    title: song.title_derived ? '' : song.title,
    ...(song.artist ? { artist: song.artist } : {}),
    notes_raw_text: includeCues ? song.notes_raw_text : '',
    ...(song.is_note ? { note: true as const } : {}),
    font_size: song.font_size,
    ...(includeCues && song.cue_document
      ? { cue_document: parseCueDocument(song.cue_document) }
      : {}),
    ...(includeCues && song.tags?.length ? { tags: song.tags } : {}),
  };
}

export function createSetlistArchive(
  setlists: Array<SetlistWithSongs & { partial?: boolean }>,
  groups: SetlistGroup[] = [],
  songs: Song[] = [],
  options: { includeCues?: boolean } = {},
): SetlistArchive {
  const includeCues = options.includeCues ?? true;
  return {
    format: 'gigbox-setlists',
    version: 6,
    exportedAt: new Date().toISOString(),
    // Importers use this to keep the cues they already have instead of blanking them.
    ...(includeCues ? {} : { cues: false as const }),
    groups: groups.map(({ name }) => name),
    ...(groups.some((group) => group.description || group.image || group.image_width != null || group.image_height != null || group.image_alignment != null || group.image_tint != null || group.image_gradient != null || group.image_background != null || group.image_blur != null || group.image_darkness != null) ? {
      groupDetails: groups.filter((group) => group.description || group.image || group.image_width != null || group.image_height != null || group.image_alignment != null || group.image_tint != null || group.image_gradient != null || group.image_background != null || group.image_blur != null || group.image_darkness != null).map((group) => ({
        name: group.name, description: group.description ?? null, image: group.image ?? null,
        ...(group.image_width != null ? { image_width: group.image_width } : {}),
        ...(group.image_height != null ? { image_height: group.image_height } : {}),
        ...(group.image_alignment != null ? { image_alignment: group.image_alignment } : {}),
        ...(group.image_tint != null ? { image_tint: group.image_tint } : {}),
        ...(group.image_gradient != null ? { image_gradient: group.image_gradient } : {}),
        ...(group.image_background != null ? { image_background: group.image_background } : {}),
        ...(group.image_crop != null ? { image_crop: group.image_crop } : {}),
        ...(group.image_blur != null ? { image_blur: group.image_blur } : {}),
        ...(group.image_darkness != null ? { image_darkness: group.image_darkness } : {}),
      })),
    } : {}),
    songs: songs.map((song) => exportSong(song, includeCues)),
    setlists: setlists.map(({ name, group_name, location, latitude, longitude, notes, date, time, items, partial }) => ({
      name,
      ...(partial ? { partial: true as const } : {}),
      group: group_name ?? null,
      ...(location ? { location } : {}),
      ...(latitude !== undefined && longitude !== undefined ? { latitude, longitude } : {}),
      ...(notes ? { notes } : {}),
      ...(date ? { date } : {}),
      ...(time ? { time } : {}),
      items: items.map((item) =>
        item.kind === 'song'
          ? { type: 'song' as const, ...exportSong(item.song, includeCues) }
          : {
              type: 'break' as const,
              ...(item.duration_minutes !== undefined
                ? { duration_minutes: item.duration_minutes }
                : {}),
            },
      ),
    })),
  };
}

function parseSong(song: unknown, setlistName: string, songIndex: number) {
  if (
    !isRecord(song) ||
    typeof song.title !== 'string' ||
    (song.artist !== undefined && typeof song.artist !== 'string') ||
    typeof song.notes_raw_text !== 'string' ||
    (song.note !== undefined && song.note !== true) ||
    (song.font_size !== undefined &&
      (typeof song.font_size !== 'number' ||
        song.font_size < MIN_FONT_SIZE ||
        song.font_size > MAX_FONT_SIZE))
  ) {
    throw new Error(`Song ${songIndex + 1} in "${setlistName}" is invalid.`);
  }

  let cueDocument: CueDocument | undefined;
  if (song.cue_document !== undefined) {
    try {
      cueDocument = validateCueDocument(song.cue_document);
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      throw new Error(
        `Song ${songIndex + 1} in "${setlistName}" has invalid cue formatting.${detail}`,
      );
    }
  }

  let tags: ReturnType<typeof validateSongTags> | undefined;
  if (song.tags !== undefined) {
    try {
      tags = validateSongTags(song.tags);
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      throw new Error(`Song ${songIndex + 1} in "${setlistName}" has invalid tags.${detail}`);
    }
  }

  return {
    type: 'song' as const,
    title: song.title,
    ...(song.artist !== undefined ? { artist: song.artist } : {}),
    notes_raw_text: song.notes_raw_text,
    ...(song.note === true ? { note: true as const } : {}),
    font_size: song.font_size,
    ...(cueDocument ? { cue_document: cueDocument } : {}),
    ...(tags?.length ? { tags } : {}),
  };
}

function parseItem(item: unknown, setlistName: string, itemIndex: number): ImportedSetlist['items'][number] {
  if (!isRecord(item)) {
    throw new Error(`Item ${itemIndex + 1} in "${setlistName}" is invalid.`);
  }
  if (item.type === 'song') {
    return parseSong(item, setlistName, itemIndex);
  }
  const durationMinutes = item.duration_minutes;
  if (item.type === 'break' && (
    durationMinutes === undefined ||
    typeof durationMinutes === 'number' &&
      Number.isSafeInteger(durationMinutes) &&
      durationMinutes > 0
  )) {
    return {
      type: 'break',
      ...(typeof durationMinutes === 'number'
        ? { duration_minutes: durationMinutes }
        : {}),
    };
  }
  throw new Error(`Item ${itemIndex + 1} in "${setlistName}" is invalid.`);
}

export function parseSetlistArchive(json: string): ImportedLibrary {
  let value: unknown;

  try {
    value = JSON.parse(json);
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }

  if (
    !isRecord(value) ||
    value.format !== 'gigbox-setlists' ||
    (value.version !== 1 &&
      value.version !== 2 &&
      value.version !== 3 &&
      value.version !== 4 &&
      value.version !== 5 &&
      value.version !== 6)
  ) {
    throw new Error('This file is not a supported Dots setlist export.');
  }

  if (!Array.isArray(value.setlists)) {
    throw new Error('The Dots export is missing its setlists.');
  }

  const groups: string[] = [];
  if (value.version === 5 || value.version === 6) {
    if (
      !Array.isArray(value.groups) ||
      value.groups.some((group) => typeof group !== 'string' || !group.trim())
    ) {
      throw new Error('The Dots export has an invalid groups list.');
    }
    const normalizedGroups = new Set<string>();
    for (const group of value.groups) {
      const cleanedGroup = (group as string).trim();
      const normalizedGroup = cleanedGroup.toLocaleLowerCase();
      if (normalizedGroups.has(normalizedGroup)) {
        throw new Error('The Dots export contains duplicate group names.');
      }
      normalizedGroups.add(normalizedGroup);
      groups.push(cleanedGroup);
    }
  }

  let groupDetails: ImportedLibrary['groupDetails'];
  if (value.groupDetails !== undefined) {
    if ((value.version !== 5 && value.version !== 6) || !Array.isArray(value.groupDetails)) {
      throw new Error('The Dots export has invalid group details.');
    }
    const seen = new Set<string>();
    groupDetails = value.groupDetails.map((details) => {
      if (!isRecord(details) || typeof details.name !== 'string') {
        throw new Error('The Dots export has invalid group details.');
      }
      const normalizedName = details.name.toLocaleLowerCase();
      if (!groups.some((name) => name.toLocaleLowerCase() === normalizedName) ||
          seen.has(normalizedName) ||
          !(details.description === null || typeof details.description === 'string') ||
          !(details.image === null || isGroupImage(details.image)) ||
          !isGroupImageDisplaySize(details.image_width) || !isGroupImageDisplaySize(details.image_height) ||
          !isGroupImageAlignment(details.image_alignment) || !isGroupImageTint(details.image_tint) ||
          !isGroupImageGradient(details.image_gradient) || !isGroupImageBackground(details.image_background) ||
          !isImageCrop(details.image_crop) || details.image_crop != null && !details.image ||
          !isGroupImageFilter(details.image_blur, 15) || !isGroupImageFilter(details.image_darkness, 100)) {
        throw new Error('The Dots export has invalid group details.');
      }
      seen.add(normalizedName);
      return { name: details.name, description: details.description, image: details.image,
        ...(details.image_width != null ? { image_width: details.image_width } : {}),
        ...(details.image_height != null ? { image_height: details.image_height } : {}),
        ...(details.image_alignment != null ? { image_alignment: details.image_alignment } : {}),
        ...(details.image_tint != null ? { image_tint: details.image_tint } : {}),
        ...(details.image_gradient != null ? { image_gradient: details.image_gradient } : {}),
        ...(details.image_background != null ? { image_background: details.image_background } : {}),
        ...(details.image_crop != null ? { image_crop: details.image_crop } : {}),
        ...(details.image_blur != null ? { image_blur: details.image_blur } : {}),
        ...(details.image_darkness != null ? { image_darkness: details.image_darkness } : {}) };
    });
  }

  const setlists = value.setlists.map((setlist, setlistIndex) => {
    if (!isRecord(setlist) || typeof setlist.name !== 'string' || !setlist.name.trim()) {
      throw new Error(`Setlist ${setlistIndex + 1} must have a name.`);
    }

    if (value.version === 3 || value.version === 4 || value.version === 5 || value.version === 6) {
      const hasVersionFiveFields = value.version === 5 || value.version === 6;
      if (!Array.isArray(setlist.items)) {
        throw new Error(`Setlist "${setlist.name}" has an invalid items list.`);
      }
      if (
        (value.version === 4 || hasVersionFiveFields) &&
        ['location', 'date', 'time'].some(
          (field) => setlist[field] !== undefined && typeof setlist[field] !== 'string',
        )
      ) {
        throw new Error(`Setlist "${setlist.name}" has invalid header details.`);
      }
      const hasCoordinates = setlist.latitude !== undefined || setlist.longitude !== undefined;
      if (
        hasVersionFiveFields &&
        hasCoordinates &&
        !(
          typeof setlist.latitude === 'number' && Math.abs(setlist.latitude) <= 90 &&
          typeof setlist.longitude === 'number' && Math.abs(setlist.longitude) <= 180
        )
      ) {
        throw new Error(`Setlist "${setlist.name}" has an invalid map position.`);
      }
      if (hasVersionFiveFields && setlist.notes !== undefined && typeof setlist.notes !== 'string') {
        throw new Error(`Setlist "${setlist.name}" has invalid header details.`);
      }
      let setlistGroup: string | null = null;
      if (hasVersionFiveFields) {
        if (setlist.group !== null && typeof setlist.group !== 'string') {
          throw new Error(`Setlist "${setlist.name}" has an invalid group.`);
        }
        if (typeof setlist.group === 'string') {
          setlistGroup = setlist.group.trim();
          const normalizedGroup = setlistGroup.toLocaleLowerCase();
          if (
            !setlistGroup ||
            !groups.some((group) => group.toLocaleLowerCase() === normalizedGroup)
          ) {
            throw new Error(`Setlist "${setlist.name}" has an invalid group.`);
          }
        }
      }
      return {
        name: setlist.name,
        group: setlistGroup,
        ...(typeof setlist.location === 'string' && setlist.location.trim()
          ? { location: setlist.location.trim() }
          : {}),
        ...(hasVersionFiveFields && hasCoordinates
          ? { latitude: setlist.latitude as number, longitude: setlist.longitude as number }
          : {}),
        ...(hasVersionFiveFields && typeof setlist.notes === 'string' && setlist.notes.trim()
          ? { notes: setlist.notes }
          : {}),
        ...(typeof setlist.date === 'string' && setlist.date.trim()
          ? { date: setlist.date.trim() }
          : {}),
        ...(typeof setlist.time === 'string' && setlist.time.trim()
          ? { time: setlist.time.trim() }
          : {}),
        ...(hasVersionFiveFields && setlist.partial === true ? { partial: true } : {}),
        items: setlist.items.map((item, itemIndex) =>
          parseItem(item, setlist.name as string, itemIndex),
        ),
      };
    }

    if (!Array.isArray(setlist.songs)) {
      throw new Error(`Setlist "${setlist.name}" has an invalid songs list.`);
    }
    return {
      name: setlist.name,
      group: null,
      items: setlist.songs.map((song, songIndex) =>
        parseSong(song, setlist.name as string, songIndex),
      ),
    };
  });

  let songs: ArchiveSong[] | undefined;
  if (value.version === 6) {
    if (!Array.isArray(value.songs)) {
      throw new Error('The Dots export has an invalid standalone songs list.');
    }
    songs = value.songs.map((song, songIndex) => {
      const parsed = parseSong(song, 'Standalone songs', songIndex);
      const { type: _type, ...archiveSong } = parsed;
      return archiveSong;
    });
  }

  if (setlists.length === 0 && groups.length === 0 && (!songs || songs.length === 0)) {
    throw new Error('This export does not contain any setlists.');
  }

  return {
    groups,
    ...(groupDetails ? { groupDetails } : {}),
    setlists,
    ...(songs ? { songs } : {}),
    ...(value.cues === false ? { cuesOmitted: true as const } : {}),
  };
}

export type CueSource = {
  title: string;
  notes_raw_text: string;
  cue_document?: string | null;
  tags?: string | null;
};

const normalizeTitle = (title: string) => title.trim().toLocaleLowerCase();

// For cue-less archives: gives an imported song the cues and tags of the existing song with the same title.
export function restoreOmittedCues<
  T extends { title: string; notes_raw_text: string; cue_document?: CueDocument; tags?: SongTag[] },
>(item: T, sources: CueSource[], used: Set<CueSource>): T {
  const key = normalizeTitle(item.title);
  const match = sources.find((source) => !used.has(source) && normalizeTitle(source.title) === key);
  if (!match) {
    return item;
  }
  used.add(match);
  return {
    ...item,
    notes_raw_text: match.notes_raw_text,
    cue_document: match.cue_document ? parseCueDocument(match.cue_document) : undefined,
    tags: parseStoredSongTags(match.tags ?? null),
  };
}
