# User guide

## Dashboard
- On first launch, choose **Group**, **Setlist**, or **Song** to start anywhere. Songs created on their own appear in the dashboard's **Songs** list; play or edit them there, or add them to a setlist later. Newly created setlists open expanded when you return to the dashboard.
- Setlists can sit at the top level or inside a one-level **group**. New and copied setlists appear at the top.
- Edit a group with its pencil to add a description and image. The image appears on the dashboard whether the group is collapsed or expanded; the description appears when expanded. Use the Load button to add or replace an image. Drag the crosshair on the dashboard preview to resize proportionally, or use the − and + buttons. Choose Crop and drag its corners to select an area, or drag inside the frame to move it; reset restores the whole image. Replacing the image resets its crop. The round image toolbar also offers alignment, image removal, colour filters, gradients and reset size. Choose a background with the colour picker or enter `#RRGGBB`. It fills the image and description container, including transparent parts of the image; filters and gradients cover only the image rectangle. The dashboard container follows the image width and alignment, leaving the app background visible around it. Only one options panel opens at a time. Alignment defaults to centre. The image fits within the available width; its default height is 150 points. These controls do not change the stored image. Newly selected images are limited to 1024 pixels on their longest side to save storage; existing and imported images are unchanged. Large images make backups larger.
- Under **Filters**, adjust softness and darkness independently; reset returns both to zero without changing the colour filter. These effects apply to the image, not its background or description.
- When all setlists are collapsed, a ☰ handle appears on each setlist; long-press and drag it to reorder within its group (or the top level). The top-level + offers "Add new setlist" or "Add new setlist from existing" (a copy). Songs and breaks inside a setlist are reordered by long-pressing and dragging their ☰ handles.
- When a setlist has a location, a small map-pin beside its location/date line opens the venue in Maps.
- Expand a setlist to see its songs and breaks. Per-setlist buttons: play (opens the whole setlist), edit details, add (+: new song, copy song from another setlist, or break), delete (−).
- Song rows: tap the title to open Performance; edit, copy, and remove (−). Copying to another setlist links the same song; choosing the current setlist asks for a new tag (e.g. Piano or Guitar) and makes an independent version of the song with the same title, placed right after the original, so its chords and notes can change separately. Songs in the same setlist can share a title only when their tags differ. The copy pickers show each song's tags so you can pick the right version.
- The standalone **Songs** list sits at the bottom of the dashboard under its own collapsible header (tap the chevron to hide or show it), and each group has its own songs after its setlists. A group's + offers "Add new setlist" or "Add new song"; the header's add-song button adds to the top-level list. New songs and songs left without a setlist go to the bottom of the top-level list. When all setlists are collapsed, long-press and drag a song's ☰ handle to reorder it. Songs have play and edit controls plus **Add to a setlist** and permanent delete actions. A standalone song linked into a setlist moves out of this list.
- A setlist's + menu has **Add existing song**, which can pick from another setlist or from the standalone **Songs** list (the song then moves out of that list into the setlist).
- Use the search button in the dashboard header to find a song by title, artist or tag: choosing a result expands its group and setlist, scrolls to it and highlights it. The search button in the performance header opens the chosen song in performance (stepping through its setlist).
- A **backup banner** appears when you have songs or setlists and have not exported for 30 days (or ever). **Remind me later** hides it for 3 days, **Dismiss** for 30.
- The **Settings** cog is at the top right of the header, as on every other screen.

## Removing songs
Songs can be standalone or linked into one or more setlists. Editing a linked song updates it everywhere it appears.
- If the song is in other setlists, removing it just takes it out of this one.
- If it is in no other setlist you can keep it in the standalone **Songs** list or remove it permanently. Deleting a setlist also keeps songs that are no longer linked to another setlist in **Songs**.

## Setlist details
- Name, group (or create one inline), date and time (native pickers), and a **location**.
- Location can be typed, filled from **Use current location**, or looked up with **Find on map**. A map position is stored with the setlist, shown as saved coordinates, and can be cleared. **Open in Maps** launches the platform map app.
- **Notes / checklist**: free text. Lines starting `[ ]` or `[x]` become tickable items in Flow.

## Song editor
Title, optional artist, coloured tags (13 soft colours; with quick picks of tags already in your library), and a cue layout that determines what appears in Performance and Flow. Songs with an artist display as **Title - Artist**. Add a **Section** for a heading such as “Verse,” a **Cue** for lyrics, chords, or stage directions, or a **Table** to align parts in columns. Blocks appear in the order listed and can be styled or edited. Choose left, centre or right alignment for each block; for tables this aligns text within each cell. The editor inputs do not change alignment, but the preview and live views do. Existing blocks default to centre. Use **Preview performance view** to preview the layout and return to the unsaved editor. Songs follow the **Default text size** from Settings unless you zoom them individually; use **Reset all song text sizes** in Settings to clear every custom song and block size.

For the Tab trial, select text or place the cursor in a cue or table cell, then tap **Tab** under that block. It inserts a tab character, replacing any selection. Tab rendering and cursor restoration still need device testing; compare the editor with the performance preview before relying on it on stage. The physical Tab key retains its normal navigation behavior.

Leaving any editor (song, setlist, group) with unsaved changes prompts **Keep editing / Discard / Save**.

## Flow view
A vertically scrolling view of the whole setlist, with notes/checklist at the top.
Header buttons (panels are mutually exclusive):
- **Auto-scroll** – play/pause plus a speed slider; dragging the page stops it.
- **Tag** – global tag size slider.
- **Zoom** – "set entire setlist" text size; each song header has its own zoom button.

Tap the pencil next to the setlist title to edit cue text and table cells inline. Save to keep changes or Cancel to discard them; editing pauses auto-scroll and hides the size controls. Use the gear icon to open Settings. Pencil and gear visibility can be changed independently in Settings. The Dots logo is the "home" button and fills the header height.

## Performance view
One cue box per song; long lines scale down to fit unless you set a manual size. Swipe left/right for next/previous (sensitivity configurable). The header shows the song title, tags and optionally "3 of 12". Tag size and zoom buttons work as in Flow, and the screen can stay awake. Tap the pencil beside the song title to enter deliberate inline edit mode for cue text and table cells. In edit mode the header shows the song's tags: tap a tag to remove it, or tap the tag-plus button to add one (name, colour, or a quick pick of tags already in your library). Tag changes are saved or discarded along with the cue edits. Save to keep changes or Cancel to discard them; swipe navigation and crawl controls are unavailable while editing. Use the gear icon to open Settings; pencil and gear visibility can be changed independently in Settings.

## Settings
See [settings.md](settings.md).

## Moving a library between devices
Export a full-library snapshot from Settings and save it through the system share
sheet. On the other device, return to the dashboard and import the file from
Settings. You can replace the library, add separate copies, or preview a merge.
Review suggested matches between devices, then choose between conflicting
records; expand their details if needed. This is manual transfer, not automatic
sync; keep separate backups and see [data and archives](data-and-archives.md)
for details and limitations.
