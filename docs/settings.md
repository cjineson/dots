# Settings

All settings are saved on-device in the SQLite `app_settings` key/value table. Resetting settings deletes that table's rows; songs and setlists are untouched.

| Setting | Key | Default | Notes |
| --- | --- | --- | --- |
| Theme (Dark / Light / System) | `theme_preference` | dark | System follows the OS scheme |
| App background colour | `background_color` | palette | Optional custom `#RRGGBB` colour |
| App background gradient | `background_gradient` | none | Optional dark, light, warm or cool gradient |
| App background image | `background_image` | none | Local image, limited to 3072 px on its longest side and 20 MiB encoded |
| App background image softness | `background_image_blur` | 0 | Image blur from 0 to 15 |
| App background image darkness | `background_image_darkness` | 0% | Black image overlay from 0% to 100% |
| App background image size | `background_image_scale` | 100% | Display scale starts at 25%; does not change the stored image |
| App background image position | `background_image_x`, `background_image_y` | centred | Offset as a percentage of the screen width and height |
| High contrast | `high_contrast` | off | Pure black/white surfaces, strong borders, brighter accent |
| Keep screen awake | `keep_awake` | on | Performance and Flow only |
| Show song position | `show_position` | on | "3 of 12" in the Performance header |
| Show edit button | `show_performance_edit_button` | on | Shows the cue-edit pencil in Performance and Flow headers |
| Show settings button | `show_performance_settings_button` | on | Shows a Settings shortcut in Performance and Flow headers |
| Swipe between songs | `swipe_mode` | normal | normal = 60 px, firm = 140 px, or off |
| Default auto-scroll speed | `auto_scroll_speed` | 40 pts/s | 1–200, step 1; also saved when changed in Flow |
| Scroll & zoom bar size | `bar_size` | m | xxs, xs, s, m, l or xl; scales the slider buttons, icons, track and thumb. Older `normal`/`large`/`huge` values map to m/l/xl |
| Text size for new songs | `default_font_size` | 18 | 10–128 |
| Tag size | `tag_size` | 12 | 12–48, step 2; shared by Performance and Flow |
| Last exported | `last_export_at` | none | Set after a successful export share |
| Backup reminder snooze | `backup_snoozed_until` | 7 days after first launch | Seeded on first launch (and after a settings reset) so the reminder is not immediate; also set by Remind me later / Dismiss |

Settings also contains Export / Import, **Export full library snapshot** for manual
transfer and previewed merge, **Reset settings**, **Delete all setlists and songs**
(double confirmation) and the app version. See [data and archives](data-and-archives.md)
for snapshot choices and backup limitations.

The background colour, image and gradient can be combined behind app screens. They are
softened with the selected palette for readability. The **Appearance** toolbar groups
theme, palette, contrast, background colour (Fill), gradient and image controls; only one
options panel opens at a time. Scroll the toolbar horizontally on narrower screens. Drag
the image preview or use its arrows to position the background; use +/− to resize it,
the image's Fill control to centre it and fill the screen, and Reset
to centre it at 100%. Open Filters for the softness and darkness sliders; the preview
updates as you adjust them. Filling may crop the image. Remove the image
to change the background colour. Colour changes preview and save as you choose them.
Cards across the app show the softened background when one is set; group-specific
image background colours, input fields, dialogs and native navigation headers retain
their own surfaces. Background settings reset with settings and can optionally
be copied to another device in a full-library snapshot.
When centred at 100% the whole background image fits on screen; moving or enlarging it
can crop its edges.

Code: `src/lib/settings.ts` (types, defaults, parsing, reminder rules), `getAppSettings`/`saveAppSetting`/`resetAppSettings` in `src/lib/db.tsx`, UI in `src/screens/SettingsScreen.tsx`. To add a setting, extend `AppSettings`, `DEFAULT_SETTINGS`, the key map and `parseSettings`, add a test in `settings.test.ts`, then surface it in the screen.
