# Data and archives

## SQLite (`gigbox.db`)
| Table | Purpose |
| --- | --- |
| `setlists` | `id, name, order_index, group_id` plus `location, date, time, latitude, longitude, notes` (added by migration) |
| `setlist_groups` | One-level groups; unique case-insensitive names, optional description and embedded image |
| `songs` | `title, artist, notes_raw_text, font_size, cue_document, tags` (JSON); songs can be standalone |
| `setlist_songs` | Links songs to setlists with `sort_order`; a song may be standalone or in several setlists |
| `setlist_breaks` | Breaks with `sort_order` and optional `duration_minutes` |
| `dashboard_preferences` | Expanded setlists / collapsed groups (and the standalone Songs block, key `standalone-songs`) |
| `app_settings` | Key/value settings, see [settings.md](settings.md) |

Migrations are additive `ALTER TABLE` checks in `initializeDatabase`. Never drop or rewrite existing columns; existing songs must keep working.
On first startup after standalone songs are introduced, the old **Ungrouped songs** holding setlist is removed and its songs are retained as standalone entries.

The database filename remains `gigbox.db` so existing local libraries continue to open after the rebrand.

## JSON archives
Export (Settings → Export) opens a checklist where you tick groups, setlists and individual songs, then writes a `.json` file and opens the share sheet. The file name defaults to `dots-export-ddmmyyyy-hhmm` and can be edited in the box above the buttons (`.json` is added automatically; illegal characters are stripped). Standalone songs appear under **Songs** in the checklist. Ticking only some songs of a setlist exports a setlist marked `partial`. The **Setlist only (no cues)** switch (off by default) exports song titles, order and font sizes without cue text or tags; the file gets a top-level `"cues": false` marker (still version 6, so older files and importers are unaffected). The current format is **version 6**; imports accept versions **1–6**.

The archive discriminator remains `gigbox-setlists` for compatibility; existing archives, including version 1 files, remain importable regardless of their filename.

Import matches existing setlists by name and group (and songs in `partial` setlists by title). If anything would be overwritten, Dots warns first and lets you **Replace** the matches, **Add as copies**, or **Cancel**. Replacing a full setlist overwrites its details and songs; replacing a `partial` setlist only updates the songs it contains and adds new ones. Importing a file marked `"cues": false` keeps the cues and tags already on matching songs (matched by title within the replaced setlist, or among standalone songs) instead of blanking them; songs with no match are added without cues or tags. Only a full export with cues resets the backup reminder.

Version 5 per-setlist fields (all optional): `location`, `latitude`, `longitude` (validated ranges), `notes`, `date`, `time`, group name. Version 6 adds a root `songs` array for standalone songs; setlist items remain ordered songs and breaks. Songs carry an optional artist, cue document, text size and tags. Earlier versions lack some of these fields. Older apps ignore the artist and may discard it when re-exporting. Add tests in `setlistArchive.test.ts` for any format change and keep v1 import working.

Cue blocks can include an optional left, centre or right alignment; blocks without it remain centred. Selective archives and full-library snapshots preserve it. Older apps may ignore the alignment and discard it when editing or re-exporting.

Selective exports can include optional group descriptions, images, crop selections, display dimensions, alignment, background colour and image effects (including softness and darkness). They are restored for new groups, but importing into an existing group does not overwrite its details. Older app versions may ignore these fields, discard them when re-exporting, or reject newer filter and gradient options.

## Full-library snapshots

Settings → **Export full library snapshot** opens the system share sheet. Save the
JSON file to a location available on the device, such as iCloud Drive, Google
Drive or Dropbox. Verify it was saved: opening the share sheet does not prove a
backup was created. Dots does not sign in to a cloud provider or sync in the
background. Availability depends on the platform and installed providers.
Snapshot exports do not reset the existing backup reminder, because the app
cannot confirm whether the share sheet saved the file.

On the other device, return to the dashboard, open Settings → **Import** and
select the snapshot. Choose **Copy settings and dashboard display state** to also
restore the source device's settings, theme, tag size, background image and backup
reminder dates. This is off by default. Without it, settings remain on this device.
Version 1 snapshots contain no settings and always leave them unchanged. The preview
offers:

- **Replace:** replace the entire library, including removing items absent from
  the file. Export and verify a separate backup first; replacement is confirmed
  twice.
- **Add as copies:** retain the current library and add separate copies of the
  snapshot's contents. Shared songs remain shared within the imported copies,
  but edits to the copies do not update the originals.
- **Preview merge:** match entities with the same stable ID automatically. For
  unique names or identical non-empty song text with different IDs, review each
  suggested match and choose whether it is the same item or should stay
  separate. Ambiguous names and text are not matched automatically. Then choose
  the device or snapshot version for each changed song, setlist or group.
  Expand **Compare details** to inspect both versions. Items found on only one
  device are kept; deletions are not inferred.
  Items from both versions of a setlist are retained, with items absent from the
  chosen version appended. A song choice affects every setlist linked to it.
  Duplicate group names are renamed and listed before confirmation. This is not
  a field-by-field merge or ongoing sync. When copying display state, matched
  and copied groups and setlists are mapped to their resulting IDs; local-only
  items retain their display state.

Snapshots made from independently created libraries or old archives have
different IDs even when titles match. Suggested matches require your approval;
other items are added separately. Already-existing duplicates on one device
are not automatically combined. Start by restoring a snapshot onto the second
device when possible. A snapshot
preserves songs, shared links, groups, ordering, cues, breaks, gig details and
device preferences. New snapshots use `dots-library-snapshot` version 2; update
both devices to a version of Dots that supports it before transferring. Older
apps reject version 2 rather than silently dropping settings. This version of
Dots still imports version 1 snapshots. The existing selective v6 archive export and v1–v6 imports remain
available. Neither snapshots nor manual merge replace independent backups.

Snapshots also include group descriptions, images, crop selections and image display dimensions, alignment, background colour and effects. When merging an older snapshot that lacks these fields, the current group's details are retained; a crop is not carried over to a different image. Replacing with an older snapshot uses defaults for missing details. Older app versions may ignore crop selections or reject snapshots using newer filter and gradient options.

Snapshots also include song artists. Merging an older snapshot without an artist field keeps the local artist on matched songs; replacing with an older snapshot clears artists.

The current browser build uses an in-memory library that is lost on reload, and
its system share support may be unavailable; it should not be relied on as
durable storage.

## Backup and reset
- Last export time and reminder snooze are stored in `app_settings`.
- **Reset settings** clears `app_settings` only.
- **Delete all data** clears setlists, groups, songs (including standalone songs), links, breaks and dashboard preferences (settings are kept).
