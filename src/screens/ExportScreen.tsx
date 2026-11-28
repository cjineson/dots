import { useMemo, useState } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { defaultExportFileName, exportFileName } from '../lib/exportFileName';
import AppBackground from '../components/AppBackground';
import { displaySongTitle } from '../lib/songTitle';
import {
  EMPTY_SELECTION,
  countSelection,
  isSetlistSelected,
  isSongSelected,
  toggleGroupSelection,
  toggleSetlistSelection,
  toggleSongSelection,
} from '../lib/archiveSelection';
import type { ExportSelection } from '../lib/archiveSelection';
import { backgroundSurfaceColor, useAppBackground, useTheme } from '../themeContext';
import type { AppTheme } from '../theme';
import type { SetlistGroup, SetlistWithSongs, Song } from '../types';

type Props = {
  setlists: SetlistWithSongs[];
  standaloneSongs: Song[];
  groups: SetlistGroup[];
  onExport: (selection: ExportSelection, fileName: string, includeCues: boolean) => void;
};

export default function ExportScreen({ setlists, standaloneSongs, groups, onExport }: Props) {
  const theme = useTheme();
  const background = useAppBackground();
  const styles = useMemo(() => createStyles(theme, background), [theme, background]);
  const [selection, setSelection] = useState<ExportSelection>(EMPTY_SELECTION);
  const [suggestedName] = useState(() => defaultExportFileName());
  const [fileName, setFileName] = useState(suggestedName);
  const [setlistOnly, setSetlistOnly] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, true>>({});
  const total = countSelection(selection);
  const allSelected =
    groups.every((group) => selection.groupIds.has(group.id)) &&
    setlists.every((setlist) => isSetlistSelected(selection, setlist)) &&
    standaloneSongs.every((song) => selection.songIds.has(song.id));

  const renderCheck = (checked: boolean) => (
    <MaterialCommunityIcons
      name={checked ? 'checkbox-marked' : 'checkbox-blank-outline'}
      size={26}
      color={checked ? theme.colors.accent_highlight : theme.colors.text_secondary}
    />
  );

  const toggleExpanded = (setlistId: string) =>
    setExpanded((current) => {
      const next = { ...current };
      if (next[setlistId]) {
        delete next[setlistId];
      } else {
        next[setlistId] = true;
      }
      return next;
    });

  const renderSetlist = (setlist: SetlistWithSongs) => {
    const open = expanded[setlist.id] === true;
    const checked = isSetlistSelected(selection, setlist);
    return (
      <View key={setlist.id}>
        <View style={[styles.row, styles.setlistRow]}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={`Export setlist ${setlist.name}`}
            accessibilityState={{ checked }}
            onPress={() => setSelection(toggleSetlistSelection(selection, setlist, setlists))}
            style={styles.rowMain}
          >
            {renderCheck(checked)}
            <Text style={styles.rowText}>{setlist.name}</Text>
            <Text style={styles.count}>{setlist.songs.length} songs</Text>
          </Pressable>
          {setlist.songs.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={open ? `Hide songs in ${setlist.name}` : `Show songs in ${setlist.name}`}
              onPress={() => toggleExpanded(setlist.id)}
              hitSlop={8}
            >
              <MaterialCommunityIcons
                name={open ? 'chevron-up' : 'chevron-down'}
                size={26}
                color={theme.colors.text_secondary}
              />
            </Pressable>
          )}
        </View>
        {open &&
          setlist.songs.map((song) => {
            const songChecked = isSongSelected(selection, setlist, song.id);
            return (
              <Pressable
                key={song.id}
                accessibilityRole="checkbox"
                accessibilityLabel={`Export song ${displaySongTitle(song)}`}
                accessibilityState={{ checked: songChecked }}
                onPress={() =>
                  setSelection(toggleSongSelection(selection, setlist, song.id, setlists))
                }
                style={[styles.row, styles.songRow]}
              >
                {renderCheck(songChecked)}
                <Text style={styles.rowText}>{displaySongTitle(song)}</Text>
              </Pressable>
            );
          })}
      </View>
    );
  };

  const ungrouped = setlists.filter((setlist) => !setlist.group_id);

  return (
    <SafeAreaView style={styles.screen}>
      <AppBackground />
      <View style={styles.footer}>
        <View style={styles.nameRow}>
          <TextInput
            accessibilityLabel="File name"
            value={fileName}
            onChangeText={setFileName}
            onBlur={() => setFileName((current) => (current.trim() ? current : suggestedName))}
            placeholder={suggestedName}
            placeholderTextColor={theme.colors.text_secondary}
            autoCapitalize="none"
            autoCorrect={false}
            selectTextOnFocus
            style={styles.nameInput}
          />
          <Text style={styles.nameExtension}>.json</Text>
        </View>
        <View style={styles.optionRow}>
          <View style={styles.optionText}>
            <Text style={styles.optionTitle}>Setlist only (no cues)</Text>
          </View>
          <Switch
            accessibilityLabel="Setlist only, no cues"
            value={setlistOnly}
            onValueChange={setSetlistOnly}
            style={styles.optionSwitch}
          />
        </View>
        <View style={styles.footerButtons}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={allSelected ? 'Select none' : 'Select all'}
          onPress={() =>
            setSelection(
              allSelected
                ? EMPTY_SELECTION
                : {
                    groupIds: new Set(groups.map((group) => group.id)),
                    setlistIds: new Set(setlists.map((setlist) => setlist.id)),
                    songIds: new Set(standaloneSongs.map((song) => song.id)),
                  },
            )
          }
          style={styles.secondaryButton}
        >
          <Text style={styles.secondaryText}>{allSelected ? 'Select none' : 'Select all'}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Export selected"
          accessibilityState={{ disabled: total === 0 }}
          disabled={total === 0}
          onPress={() => onExport(selection, exportFileName(fileName, suggestedName), !setlistOnly)}
          style={[styles.primaryButton, total === 0 && styles.disabled]}
        >
          <Text style={styles.primaryText}>Export selected</Text>
        </Pressable>
        </View>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Text style={styles.hint}>
          Choose groups, setlists or individual songs. Picking only some songs of a setlist exports
          just those songs.
        </Text>
        {groups.map((group) => (
          <View key={group.id}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={`Export group ${group.name}`}
              accessibilityState={{ checked: selection.groupIds.has(group.id) }}
              onPress={() => setSelection(toggleGroupSelection(selection, group, setlists))}
              testID="export-group-card" style={[styles.row, styles.groupRow]}
            >
              {renderCheck(selection.groupIds.has(group.id))}
              <Text style={[styles.rowText, styles.groupText]}>{group.name}</Text>
            </Pressable>
            {setlists.filter((setlist) => setlist.group_id === group.id).map(renderSetlist)}
          </View>
        ))}
        {ungrouped.length > 0 && groups.length > 0 && (
          <Text style={styles.sectionTitle}>No group</Text>
        )}
        {ungrouped.map(renderSetlist)}
        {standaloneSongs.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Songs</Text>
            {standaloneSongs.map((song) => {
              const checked = selection.songIds.has(song.id);
              return (
                <Pressable
                  key={song.id}
                  accessibilityRole="checkbox"
                  accessibilityLabel={`Export standalone song ${displaySongTitle(song)}`}
                  accessibilityState={{ checked }}
                  onPress={() =>
                    setSelection({
                      ...selection,
                      songIds: checked
                        ? new Set([...selection.songIds].filter((id) => id !== song.id))
                        : new Set([...selection.songIds, song.id]),
                    })
                  }
                  style={[styles.row, styles.songRow]}
                >
                  {renderCheck(checked)}
                  <Text style={styles.rowText}>{displaySongTitle(song)}</Text>
                </Pressable>
              );
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: AppTheme, background: ReturnType<typeof useAppBackground>) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { padding: 16, gap: 6 },
  hint: { color: theme.colors.text_secondary, fontSize: 13, marginBottom: 8 },
  sectionTitle: {
    marginTop: 12,
    color: theme.colors.text_secondary,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: backgroundSurfaceColor(theme.colors.surface, background),
  },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  groupRow: { marginTop: 8, backgroundColor: backgroundSurfaceColor(theme.colors.surface_card, background) },
  setlistRow: { marginTop: 4, marginLeft: 12 },
  songRow: { marginTop: 4, marginLeft: 32 },
  rowText: { flex: 1, color: theme.colors.text_primary, fontSize: 16 },
  groupText: { fontWeight: '700' },
  count: { color: theme.colors.text_secondary, fontSize: 12 },
  footer: {
    gap: 10,
    padding: 12,
    borderBottomWidth: 1,
    borderColor: theme.colors.border_contrast,
  },
  footerButtons: { flexDirection: 'row', gap: 10 },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: theme.colors.surface,
  },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  optionText: { flex: 1 },
  optionSwitch: { transform: [{ scale: 0.75 }] },
  optionTitle: { color: theme.colors.text_primary, fontSize: 13, fontWeight: '600' },
  nameInput: { flex: 1, color: theme.colors.text_primary, fontSize: 18, paddingVertical: 14 },
  nameExtension: { color: theme.colors.text_secondary, fontSize: 18 },
  primaryButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    borderRadius: 10,
    backgroundColor: theme.colors.action_primary,
  },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  secondaryButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: theme.colors.surface_card,
  },
  secondaryText: { color: theme.colors.text_primary, fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.4 },
});
