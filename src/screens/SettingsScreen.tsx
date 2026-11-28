import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import * as ImagePicker from 'expo-image-picker';
import {
  Alert,
  Image,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import type { GestureResponderEvent } from 'react-native';

import FontSizeZoomControl from '../components/FontSizeZoomControl';
import AppBackground from '../components/AppBackground';
import BackgroundColourControls from '../components/BackgroundColourControls';
import SongTags from '../components/SongTags';
import { formatBuildTime, readBuildInfo } from '../lib/buildInfo';
import { prepareEmbeddedImage } from '../lib/embeddedImage';
import { isGroupImageBackground } from '../lib/groupDetails';
import { DEFAULT_TAG_SIZE, MAX_TAG_SIZE, MIN_TAG_SIZE, TAG_SIZE_STEP } from '../lib/fontSize';
import {
  AUTO_SCROLL_SLIDER_CURVE,
  AUTO_SCROLL_SPEED_STEP,
  MAX_APP_BACKGROUND_IMAGE_SIZE,
  MAX_AUTO_SCROLL_SPEED,
  MIN_AUTO_SCROLL_SPEED,
  clampBackgroundImagePosition,
} from '../lib/settings';
import { BAR_SIZE_STEP, MAX_BAR_SIZE, MIN_BAR_SIZE } from '../lib/settings';
import type { AppBackgroundGradient, AppSettings, SwipeMode } from '../lib/settings';
import { backgroundSurfaceColor, useTheme } from '../themeContext';
import type { ThemePreference } from '../themeContext';
import { PALETTE_OPTIONS } from '../theme';
import type { AppTheme } from '../theme';

type SettingsScreenProps = {
  themePreference: ThemePreference;
  onThemePreferenceChange: (preference: ThemePreference) => void;
  onExportLibrary: () => void;
  onExportSnapshot: () => void;
  onImportLibrary: () => void;
  settings: AppSettings;
  onSettingChange: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
  tagSize: number;
  onTagSizeChange: (tagSize: number, persist: boolean) => void;
  onResetSettings: () => void;
  onClearAllData: () => void;
  onResetSongSizes: () => void;
  hasData: boolean;
};

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string }> = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'System' },
];

const SWIPE_OPTIONS: Array<{ value: SwipeMode; label: string }> = [
  { value: 'normal', label: 'Normal' },
  { value: 'firm', label: 'Firm' },
  { value: 'off', label: 'Off' },
];

const BACKGROUND_GRADIENT_OPTIONS: Array<{ value: AppBackgroundGradient; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'warm', label: 'Warm' },
  { value: 'cool', label: 'Cool' },
];

function formatLastExport(lastExportAt: string | null) {
  return lastExportAt ? new Date(lastExportAt).toLocaleString() : 'Never';
}

export default function SettingsScreen({
  themePreference,
  onThemePreferenceChange,
  onExportLibrary,
  onExportSnapshot,
  onImportLibrary,
  settings,
  onSettingChange,
  tagSize,
  onTagSizeChange,
  onResetSettings,
  onClearAllData,
  onResetSongSizes,
  hasData,
}: SettingsScreenProps) {
  const theme = useTheme();
  const windowSize = useWindowDimensions();
  const styles = useMemo(() => createStyles(theme, settings), [theme, settings]);
  const buildInfo = readBuildInfo(Constants.expoConfig);
  const builtAtLabel = formatBuildTime(buildInfo.builtAt);

  const confirmReset = () =>
    Alert.alert('Reset settings?', 'Theme, sizes and performance options return to their defaults. Your songs and setlists are kept.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', style: 'destructive', onPress: onResetSettings },
    ]);

  const confirmResetSizes = () =>
    Alert.alert('Reset all song text sizes?', 'Every song will use the default text size. Custom sizes on songs and text blocks are removed.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', style: 'destructive', onPress: onResetSongSizes },
    ]);

  const confirmClear = () =>
    Alert.alert(
      'Delete all data?',
      'This removes every setlist, group and song. Export a backup first if you might need them.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          style: 'destructive',
          onPress: () =>
            Alert.alert('Really delete everything?', 'This cannot be undone.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete all', style: 'destructive', onPress: onClearAllData },
            ]),
        },
      ],
    );

  const [barSizeDraft, setBarSizeDraft] = useState<number | null>(null);
  const [appearancePanel, setAppearancePanel] = useState<'theme' | 'palette' | 'colour' | 'gradient' | 'image' | null>(null);
  const [imagePanel, setImagePanel] = useState<'position' | 'filters'>('position');
  const [backgroundDraft, setBackgroundDraft] = useState(settings.backgroundColor ?? '');
  const backgroundDraftRef = useRef(backgroundDraft);
  const backgroundInteracting = useRef(false);
  const [adjustingBackground, setAdjustingBackground] = useState(false);
  const [pickingBackground, setPickingBackground] = useState(false);
  const [backgroundPositionDraft, setBackgroundPositionDraft] = useState<{ x: number; y: number } | null>(null);
  const [backgroundBlurDraft, setBackgroundBlurDraft] = useState<number | null>(null);
  const [backgroundDarknessDraft, setBackgroundDarknessDraft] = useState<number | null>(null);
  const backgroundPositionRef = useRef<{ x: number; y: number } | null>(null);
  const backgroundDrag = useRef<{ pageX: number; pageY: number; x: number; y: number; width: number; height: number } | null>(null);
  const [previewSize, setPreviewSize] = useState({ width: 0, height: 0 });
  const [screenSize, setScreenSize] = useState({ width: 0, height: 0 });
  const [backgroundImageDimensions, setBackgroundImageDimensions] = useState<{ uri: string; width: number; height: number } | null>(null);
  useEffect(() => {
    backgroundDraftRef.current = settings.backgroundColor ?? '';
    setBackgroundDraft(backgroundDraftRef.current);
  }, [settings.backgroundColor]);
  useEffect(() => {
    const uri = settings.backgroundImage;
    if (!uri) return;
    let active = true;
    Image.getSize(uri, (width, height) => {
      if (active && width > 0 && height > 0) setBackgroundImageDimensions({ uri, width, height });
    }, (error) => {
      if (active) console.warn('Could not measure background image', error);
    });
    return () => { active = false; };
  }, [settings.backgroundImage]);

  const saveBackgroundColour = (value: string) => {
    if (value === '' || isGroupImageBackground(value)) {
      onSettingChange('backgroundColor', value || null);
    }
  };
  const changeBackgroundColour = (value: string) => {
    backgroundDraftRef.current = value;
    setBackgroundDraft(value);
    if (!backgroundInteracting.current) saveBackgroundColour(value);
  };
  const interactWithBackgroundColour = (interacting: boolean) => {
    backgroundInteracting.current = interacting;
    setAdjustingBackground(interacting);
    if (!interacting) saveBackgroundColour(backgroundDraftRef.current);
  };

  const chooseBackgroundImage = async () => {
    setPickingBackground(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (!result.canceled) onSettingChange('backgroundImage', await prepareEmbeddedImage(result.assets[0], MAX_APP_BACKGROUND_IMAGE_SIZE));
    } catch (error) {
      Alert.alert('Could not set background image', error instanceof Error ? error.message : 'An unexpected error occurred.');
    } finally {
      setPickingBackground(false);
    }
  };

  const moveBackground = (event: GestureResponderEvent) => {
    const start = backgroundDrag.current;
    if (!start || !start.width || !start.height) return;
    const position = {
      x: clampBackgroundImagePosition(start.x + (event.nativeEvent.pageX - start.pageX) / start.width * 100),
      y: clampBackgroundImagePosition(start.y + (event.nativeEvent.pageY - start.pageY) / start.height * 100),
    };
    backgroundPositionRef.current = position;
    setBackgroundPositionDraft(position);
  };
  const finishMovingBackground = () => {
    const position = backgroundPositionRef.current;
    backgroundDrag.current = null;
    backgroundPositionRef.current = null;
    if (position) {
      onSettingChange('backgroundImageX', position.x);
      onSettingChange('backgroundImageY', position.y);
    }
    setBackgroundPositionDraft(null);
    setAdjustingBackground(false);
  };
  const nudgeBackground = (axis: 'backgroundImageX' | 'backgroundImageY', delta: number) =>
    onSettingChange(axis, clampBackgroundImagePosition(settings[axis] + delta));
  const screenWidth = screenSize.width || windowSize.width;
  const screenHeight = screenSize.height || windowSize.height;
  const previewWidth = Math.min(180, 240 * screenWidth / Math.max(1, screenHeight));
  const imageDimensions = backgroundImageDimensions?.uri === settings.backgroundImage ? backgroundImageDimensions : null;
  const imageRatio = imageDimensions ? imageDimensions.width / imageDimensions.height : null;
  const screenRatio = Math.max(1, screenWidth) / Math.max(1, screenHeight);
  const windowRatio = Math.max(1, windowSize.width) / Math.max(1, windowSize.height);
  const fillScale = imageRatio
    ? Math.ceil(Math.max(imageRatio / screenRatio, screenRatio / imageRatio, imageRatio / windowRatio, windowRatio / imageRatio) * 10) * 10
    : null;

  const renderSegments = <T extends string>(
    options: Array<{ value: T; label: string }>,
    selectedValue: T,
    onSelect: (value: T) => void,
    labelSuffix: string,
    wrap = false,
  ) => (
    <View style={wrap ? styles.segmentedWrap : styles.segmented}>
      {options.map((option) => {
        const selected = selectedValue === option.value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityLabel={`${option.label} ${labelSuffix}`}
            accessibilityState={{ selected }}
            aria-pressed={selected}
            onPress={() => onSelect(option.value)}
            style={[styles.segment, wrap && styles.segmentChip, selected && styles.segmentSelected]}
          >
            <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  const renderSwitch = (
    label: string,
    hint: string,
    key:
      | 'keepAwake'
      | 'showPerformanceEditButton'
      | 'showPerformanceSettingsButton',
  ) => (
    <View style={styles.row}>
      <View style={styles.rowBody}>
        <Text style={styles.rowText}>{label}</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
      <Switch
        accessibilityLabel={label}
        value={settings[key]}
        onValueChange={(value) => onSettingChange(key, value)}
      />
    </View>
  );

  return (
    <SafeAreaView style={styles.screen} onLayout={(event) => {
      const { width, height } = event.nativeEvent.layout;
      setScreenSize((current) => current.width === width && current.height === height ? current : { width, height });
    }}>
      <AppBackground colorOverride={appearancePanel === 'colour' && (backgroundDraft === '' || isGroupImageBackground(backgroundDraft)) ? backgroundDraft || null : undefined}
        positionOverride={backgroundPositionDraft ?? undefined} blurOverride={backgroundBlurDraft ?? undefined} darknessOverride={backgroundDarknessDraft ?? undefined} />
      <ScrollView contentContainerStyle={styles.content} scrollEnabled={!adjustingBackground} keyboardShouldPersistTaps="handled">
        <Text style={styles.sectionTitle}>Appearance</Text>
          <View testID="appearance-toolbar" style={styles.backgroundToolbar}>
            {([
              ['theme', 'theme-light-dark', 'Theme', 'Theme options'],
              ['palette', 'palette', 'Palette', 'Colour palette options'],
              ['image', 'image', 'Image', 'App background image options'],
              ['colour', 'format-color-fill', 'Background', 'Choose app background colour'],
              ['gradient', 'gradient-vertical', 'Gradient', 'App background gradient options'],
              ['contrast', 'contrast-circle', 'Contrast', 'High contrast'],
            ] as const).map(([panel, icon, label, accessibilityLabel]) => (
              <Pressable key={panel} accessibilityRole={panel === 'contrast' ? 'switch' : 'button'} accessibilityLabel={accessibilityLabel}
                disabled={panel === 'colour' && !!settings.backgroundImage}
                accessibilityState={panel === 'contrast'
                  ? { checked: settings.highContrast }
                  : { expanded: appearancePanel === panel, disabled: panel === 'colour' && !!settings.backgroundImage }}
                aria-expanded={panel === 'contrast' ? undefined : appearancePanel === panel}
                aria-checked={panel === 'contrast' ? settings.highContrast : undefined}
                accessibilityHint={panel === 'colour' && settings.backgroundImage ? 'Remove the background image to change the background colour.' : undefined}
                onPress={() => {
                  if (panel === 'contrast') {
                    setAppearancePanel(null);
                    onSettingChange('highContrast', !settings.highContrast);
                    return;
                  }
                  if (panel === 'colour') {
                    backgroundDraftRef.current = settings.backgroundColor ?? '';
                    setBackgroundDraft(backgroundDraftRef.current);
                  }
                  setAppearancePanel(appearancePanel === panel ? null : panel);
                }} style={[styles.backgroundTool, panel === 'colour' && !!settings.backgroundImage && styles.backgroundToolDisabled]}>
                <View style={[styles.backgroundToolIcon, (panel === 'contrast' ? settings.highContrast : appearancePanel === panel) && styles.backgroundToolSelected]}>
                  <MaterialCommunityIcons name={icon} size={22} color={theme.colors.on_accent} />
                </View>
                <Text style={styles.backgroundToolLabel}>{label}</Text>
              </Pressable>
            ))}
          </View>
          {settings.backgroundImage && <Text style={styles.hint}>Remove the background image to change its background colour.</Text>}
          {appearancePanel === 'theme' && <View style={styles.backgroundOptions}>
            <Text style={styles.label}>Theme</Text>
            {renderSegments(THEME_OPTIONS, themePreference,
              (value) => { onThemePreferenceChange(value); setAppearancePanel(null); }, 'theme', true)}
          </View>}
          {appearancePanel === 'palette' && <View style={styles.backgroundOptions}>
            <Text style={styles.label}>Colour palette</Text>
            {renderSegments(PALETTE_OPTIONS, settings.palette,
              (value) => { onSettingChange('palette', value); setAppearancePanel(null); }, 'palette', true)}
            <Text style={styles.hint}>Every palette follows the Dark/Light/System theme.</Text>
          </View>}
          {appearancePanel === 'colour' && <View style={styles.backgroundOptions}>
            <BackgroundColourControls value={backgroundDraft} onChange={changeBackgroundColour} onInteracting={interactWithBackgroundColour}
              inputLabel="App background colour hex" />
            <View style={styles.segmentedWrap}>
              <Pressable accessibilityRole="button" accessibilityLabel="Done choosing app background colour"
                disabled={backgroundDraft !== '' && !isGroupImageBackground(backgroundDraft)} style={styles.backgroundButton}
                onPress={() => setAppearancePanel(null)}>
                <Text style={styles.rowText}>Done</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Use palette background colour" style={styles.backgroundButton}
                onPress={() => { changeBackgroundColour(''); setAppearancePanel(null); }}>
                <Text style={styles.rowText}>Use palette</Text>
              </Pressable>
            </View>
          </View>}
          {appearancePanel === 'gradient' && <View style={styles.backgroundOptions}>
            <Text style={styles.label}>Background gradient</Text>
            {renderSegments(BACKGROUND_GRADIENT_OPTIONS, settings.backgroundGradient,
              (value) => { onSettingChange('backgroundGradient', value); setAppearancePanel(null); }, 'background gradient', true)}
          </View>}
          {appearancePanel === 'image' && <View style={styles.backgroundOptions}>
            <Text style={styles.hint}>Backgrounds are softened with the selected palette for readability.</Text>
            <Text style={styles.hint}>Centred at 100%, the whole image fits. Moving or enlarging it may crop the edges.</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Choose app background image"
              disabled={pickingBackground} onPress={() => void chooseBackgroundImage()} style={styles.backgroundButton}>
              <Text style={styles.rowText}>{pickingBackground ? 'Preparing image...' : settings.backgroundImage ? 'Change background image' : 'Choose background image'}</Text>
            </Pressable>
            {settings.backgroundImage && <>
              <Text style={styles.hint}>Drag the preview or use the arrows to move the image.</Text>
              <View testID="app-background-preview" accessibilityRole="image" accessibilityLabel="App background image preview"
                accessibilityHint="Drag the preview or use the directional buttons."
                onLayout={(event) => setPreviewSize(event.nativeEvent.layout)}
                onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
                onResponderTerminationRequest={() => false}
                onResponderGrant={(event) => {
                  backgroundDrag.current = { pageX: event.nativeEvent.pageX, pageY: event.nativeEvent.pageY,
                    x: settings.backgroundImageX, y: settings.backgroundImageY, width: previewSize.width, height: previewSize.height };
                  backgroundPositionRef.current = { x: settings.backgroundImageX, y: settings.backgroundImageY };
                  setAdjustingBackground(true);
                }}
                onResponderMove={moveBackground}
                onResponderRelease={(event) => { moveBackground(event); finishMovingBackground(); }}
                onResponderTerminate={finishMovingBackground}
                style={[styles.backgroundPreview, { width: previewWidth, height: previewWidth * screenHeight / Math.max(1, screenWidth) }]}>
                <AppBackground preview positionOverride={backgroundPositionDraft ?? undefined}
                  blurOverride={backgroundBlurDraft ?? undefined} darknessOverride={backgroundDarknessDraft ?? undefined} />
                <MaterialCommunityIcons name="cursor-move" size={24} color={theme.colors.text_primary} />
              </View>
              <View style={styles.backgroundToolbar}>
                {([
                  ['position', 'cursor-move', 'Position', 'App background image position options'],
                  ['filters', 'tune', 'Filters', 'App background image filter options'],
                ] as const).map(([panel, icon, label, accessibilityLabel]) => (
                  <Pressable key={panel} accessibilityRole="button" accessibilityLabel={accessibilityLabel}
                    accessibilityState={{ expanded: imagePanel === panel }} aria-expanded={imagePanel === panel}
                    onPress={() => setImagePanel(panel)} style={styles.backgroundTool}>
                    <View style={[styles.backgroundToolIcon, imagePanel === panel && styles.backgroundToolSelected]}>
                      <MaterialCommunityIcons name={icon} size={22} color={theme.colors.on_accent} />
                    </View>
                    <Text style={styles.backgroundToolLabel}>{label}</Text>
                  </Pressable>
                ))}
              </View>
              {imagePanel === 'position' && <>
              <Text style={styles.rowText}>Image size: {settings.backgroundImageScale}%</Text>
              <View style={styles.backgroundToolbar}>
                {([
                  ['minus', 'Smaller', 'Make app background image smaller', settings.backgroundImageScale <= 25, () => onSettingChange('backgroundImageScale', Math.max(25, settings.backgroundImageScale - 10))],
                  ['plus', 'Larger', 'Make app background image larger', settings.backgroundImageScale >= Number.MAX_SAFE_INTEGER, () => onSettingChange('backgroundImageScale', Math.min(Number.MAX_SAFE_INTEGER, settings.backgroundImageScale + 10))],
                  ['image-size-select-large', 'Fill', 'Fill screen with app background image', fillScale === null, () => {
                    if (fillScale === null) return;
                    onSettingChange('backgroundImageScale', fillScale);
                    onSettingChange('backgroundImageX', 0);
                    onSettingChange('backgroundImageY', 0);
                  }],
                  ['arrow-left', 'Left', 'Move app background image left', settings.backgroundImageX <= -100, () => nudgeBackground('backgroundImageX', -5)],
                  ['arrow-up', 'Up', 'Move app background image up', settings.backgroundImageY <= -100, () => nudgeBackground('backgroundImageY', -5)],
                  ['arrow-down', 'Down', 'Move app background image down', settings.backgroundImageY >= 100, () => nudgeBackground('backgroundImageY', 5)],
                  ['arrow-right', 'Right', 'Move app background image right', settings.backgroundImageX >= 100, () => nudgeBackground('backgroundImageX', 5)],
                  ['restore', 'Reset', 'Reset app background image size and position', false, () => {
                    onSettingChange('backgroundImageScale', 100);
                    onSettingChange('backgroundImageX', 0);
                    onSettingChange('backgroundImageY', 0);
                  }],
                ] as const).map(([icon, label, accessibilityLabel, disabled, onPress]) => (
                  <Pressable key={icon} accessibilityRole="button" accessibilityLabel={accessibilityLabel}
                    disabled={disabled} accessibilityState={{ disabled }} onPress={onPress}
                    style={[styles.backgroundTool, disabled && styles.backgroundToolDisabled]}>
                    <View style={styles.backgroundToolIcon}>
                      <MaterialCommunityIcons name={icon} size={22} color={theme.colors.on_accent} />
                    </View>
                    <Text style={styles.backgroundToolLabel}>{label}</Text>
                  </Pressable>
                ))}
              </View>
              </>}
              {imagePanel === 'filters' && <>
              <FontSizeZoomControl alwaysShowLabel size={settings.barSize} label="Background image softness"
                value={backgroundBlurDraft ?? settings.backgroundImageBlur} min={0} max={15} step={1}
                decreaseIcon="minus" increaseIcon="plus" decreaseLabel="Less background image softness" increaseLabel="More background image softness"
                onValueChange={(value, persist) => {
                  setBackgroundBlurDraft(persist ? null : value);
                  if (persist) onSettingChange('backgroundImageBlur', value);
                }} />
              <FontSizeZoomControl alwaysShowLabel size={settings.barSize} label="Background image darkness"
                value={backgroundDarknessDraft ?? settings.backgroundImageDarkness} min={0} max={100} step={10}
                decreaseIcon="minus" increaseIcon="plus" decreaseLabel="Less background image darkness" increaseLabel="More background image darkness"
                onValueChange={(value, persist) => {
                  setBackgroundDarknessDraft(persist ? null : value);
                  if (persist) onSettingChange('backgroundImageDarkness', value);
                }} />
              <Pressable accessibilityRole="button" accessibilityLabel="Reset background image filters" style={styles.backgroundButton}
                onPress={() => {
                  setBackgroundBlurDraft(null);
                  setBackgroundDarknessDraft(null);
                  onSettingChange('backgroundImageBlur', 0);
                  onSettingChange('backgroundImageDarkness', 0);
                }}>
                <Text style={styles.rowText}>Reset filters</Text>
              </Pressable>
              </>}
              <Pressable accessibilityRole="button" accessibilityLabel="Remove app background image"
                disabled={pickingBackground} onPress={() => onSettingChange('backgroundImage', null)} style={styles.backgroundButton}>
                <Text style={styles.rowText}>Remove background image</Text>
              </Pressable>
            </>}
          </View>}
        <Text style={styles.sectionTitle}>Performance</Text>
        {renderSwitch('Keep screen awake', 'Stops the screen sleeping in Performance and Flow.', 'keepAwake')}
        {renderSwitch(
          'Show edit button',
          'Shows the pencil in Performance and Flow headers.',
          'showPerformanceEditButton',
        )}
        {renderSwitch(
          'Show settings button',
          'Shows a shortcut to Settings in Performance and Flow headers.',
          'showPerformanceSettingsButton',
        )}
        <Text style={styles.label}>Swipe between songs</Text>
        {renderSegments(
          SWIPE_OPTIONS,
          settings.swipeMode,
          (value) => onSettingChange('swipeMode', value),
          'swipe',
          true,
        )}

        <Text style={styles.sectionTitle}>Defaults</Text>
        <Text style={styles.label}>Scroll & zoom bar size</Text>
        <FontSizeZoomControl
          alwaysShowLabel
          size={settings.barSize}
          label="Scroll & zoom bar size"
          value={barSizeDraft ?? settings.barSize}
          min={MIN_BAR_SIZE}
          max={MAX_BAR_SIZE}
          step={BAR_SIZE_STEP}
          decreaseIcon="minus"
          increaseIcon="plus"
          decreaseLabel="Smaller bars"
          increaseLabel="Larger bars"
          onValueChange={(value, persist) => {
            setBarSizeDraft(persist ? null : value);
            if (persist) {
              onSettingChange('barSize', value);
            }
          }}
        />
        <FontSizeZoomControl
          alwaysShowLabel
          size={settings.barSize}
          label="Default auto-scroll speed (pts/sec)"
          value={settings.autoScrollSpeed}
          min={MIN_AUTO_SCROLL_SPEED}
          max={MAX_AUTO_SCROLL_SPEED}
          step={AUTO_SCROLL_SPEED_STEP}
          curve={AUTO_SCROLL_SLIDER_CURVE}
          decreaseIcon="tortoise"
          increaseIcon="rabbit"
          decreaseLabel="Slower"
          increaseLabel="Faster"
          onValueChange={(value, persist) => {
            if (persist) {
              onSettingChange('autoScrollSpeed', value);
            }
          }}
        />
        <View style={styles.sizeRow}>
          <View style={styles.sizeControl}>
            <FontSizeZoomControl
              alwaysShowLabel
              size={settings.barSize}
              label="Default text size"
              value={settings.defaultFontSize}
              min={10}
              max={64}
              onValueChange={(value, persist) => {
                if (persist) {
                  onSettingChange('defaultFontSize', value);
                }
              }}
            />
          </View>
            <View style={styles.previewBox}>
              <Text style={[styles.previewText, { fontSize: settings.defaultFontSize }]}>Aa</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Reset all song text sizes"
                accessibilityHint="Clears sizes set on individual songs and text blocks so every song uses the default."
                style={[styles.resetSizesButton, !hasData && styles.disabledRow]}
                disabled={!hasData}
                onPress={confirmResetSizes}
              >
                <MaterialCommunityIcons name="format-size" size={16} color={theme.colors.action_primary} />
                <Text style={styles.resetSizesText}>Reset all</Text>
              </Pressable>
            </View>
        </View>
        <View style={styles.sizeRow}>
          <View style={styles.sizeControl}>
            <FontSizeZoomControl
              alwaysShowLabel
              size={settings.barSize}
              label="Tag size"
              value={tagSize}
              min={MIN_TAG_SIZE}
              max={MAX_TAG_SIZE}
              step={TAG_SIZE_STEP}
              onValueChange={onTagSizeChange}
            />
          </View>
          <View style={styles.tagSample}>
            <SongTags
              tags={[{ label: 'Aa', color: '#FFB74D' }]}
              compact
              scale={tagSize / DEFAULT_TAG_SIZE}
            />
          </View>
        </View>

        <Text style={styles.sectionTitle}>Library</Text>
        <Text style={styles.hint}>Last exported: {formatLastExport(settings.lastExportAt)}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Export"
          style={styles.row}
          onPress={onExportLibrary}
        >
          <MaterialCommunityIcons name="database-export" size={26} color={theme.colors.action_primary} />
          <Text style={styles.rowText}>Export</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Import"
          style={styles.row}
          onPress={onImportLibrary}
        >
          <MaterialCommunityIcons name="database-import" size={26} color={theme.colors.action_edit} />
          <Text style={styles.rowText}>Import</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Export full library snapshot"
          style={styles.row}
          onPress={onExportSnapshot}
        >
          <MaterialCommunityIcons name="database-export" size={26} color={theme.colors.action_primary} />
          <View style={styles.rowBody}>
            <Text style={styles.rowText}>Export full library snapshot</Text>
            <Text style={styles.hint}>For manual transfer or merge between devices. Older Dots versions cannot import snapshots.</Text>
          </View>
        </Pressable>

        <Text style={styles.sectionTitle}>Data</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reset settings"
          style={styles.row}
          onPress={confirmReset}
        >
          <MaterialCommunityIcons name="backup-restore" size={26} color={theme.colors.accent_highlight} />
          <Text style={styles.rowText}>Reset settings to defaults</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete all data"
          accessibilityState={{ disabled: !hasData }}
          disabled={!hasData}
          style={[styles.row, !hasData && styles.disabledRow]}
          onPress={confirmClear}
        >
          <MaterialCommunityIcons name="delete-forever-outline" size={26} color={theme.colors.action_danger} />
          <Text style={[styles.rowText, { color: theme.colors.action_danger }]}>Delete all setlists and songs</Text>
        </Pressable>

        <Text style={styles.sectionTitle}>About</Text>
        <Text style={styles.hint}>
          Dots version {buildInfo.version}
          {buildInfo.commit ? ` (${buildInfo.commit})` : ''}
        </Text>
        <Text style={styles.hint}>
          {builtAtLabel ? `Built ${builtAtLabel}` : 'Development build (not published)'}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: AppTheme, background: AppSettings) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    content: {
      padding: 20,
      gap: 12,
    },
    sectionTitle: {
      marginTop: 8,
      color: theme.colors.text_secondary,
      fontSize: 14,
      fontWeight: '600',
      textTransform: 'uppercase',
    },
    label: {
      color: theme.colors.text_secondary,
      fontSize: 13,
      fontWeight: '600',
    },
    hint: {
      color: theme.colors.text_secondary,
      fontSize: 13,
    },
    backgroundOptions: {
      gap: 10,
      padding: 12,
      borderRadius: 10,
      backgroundColor: backgroundSurfaceColor(theme.colors.surface, background),
    },
    backgroundButton: {
      minHeight: 48,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: theme.colors.border_contrast,
      backgroundColor: theme.colors.surface,
    },
    backgroundToolbar: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
    backgroundTool: { width: 70, minHeight: 58, alignItems: 'center', justifyContent: 'center', gap: 2 },
    backgroundToolDisabled: { opacity: 0.4 },
    backgroundToolIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.action_extra, borderWidth: 2, borderColor: 'transparent' },
    backgroundToolSelected: { borderColor: theme.colors.accent_highlight },
    backgroundToolLabel: { color: theme.colors.text_primary, fontSize: 10, textAlign: 'center' },
    backgroundPreview: { alignSelf: 'center', overflow: 'hidden', borderWidth: 1, borderColor: theme.colors.border_contrast, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.background },
    segmented: {
      flexDirection: 'row',
      borderWidth: 1,
      borderColor: theme.colors.border_contrast,
      borderRadius: 12,
      overflow: 'hidden',
    },
    segmentedWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    segmentChip: {
      flexGrow: 1,
      flexBasis: '22%',
      borderWidth: 1,
      borderColor: theme.colors.border_contrast,
      borderRadius: 10,
    },
    segment: {
      flex: 1,
      minHeight: 48,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: theme.colors.surface,
    },
    segmentSelected: {
      backgroundColor: theme.colors.accent_highlight,
    },
    segmentText: {
      color: theme.colors.text_primary,
      fontWeight: '600',
    },
    segmentTextSelected: {
      color: theme.colors.on_accent,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 56,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderWidth: 1,
      borderColor: theme.colors.border_contrast,
      borderRadius: 12,
      backgroundColor: backgroundSurfaceColor(theme.colors.surface, background),
    },
    rowBody: {
      flex: 1,
      gap: 2,
    },
    sizeRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 8,
    },
    sizeControl: {
      flex: 1,
    },
    previewBox: {
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 6,
      minWidth: 96,
      marginBottom: 8,
      padding: 10,
      borderWidth: 1,
      borderColor: theme.colors.border_contrast,
      borderRadius: 12,
      backgroundColor: backgroundSurfaceColor(theme.colors.surface_card, background),
    },
    previewText: {
      flexShrink: 1,
      color: theme.colors.text_primary,
    },
    tagSample: {
      minWidth: 72,
      alignItems: 'center',
      justifyContent: 'center',
      paddingBottom: 8,
    },
    resetSizesButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderWidth: 1,
      borderColor: theme.colors.border_contrast,
      borderRadius: 10,
      backgroundColor: theme.colors.surface,
    },
    resetSizesText: {
      color: theme.colors.text_secondary,
      fontSize: 11,
    },
    disabledRow: {
      opacity: 0.4,
    },
    rowText: {
      color: theme.colors.text_primary,
      fontSize: 16,
    },
  });
