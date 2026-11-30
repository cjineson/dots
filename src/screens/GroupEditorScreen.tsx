import React, { useCallback, useMemo, useRef, useState } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { GestureResponderEvent, LayoutRectangle } from 'react-native';

import GroupImage from '../components/GroupImage';
import ImageCropSelector from '../components/ImageCropSelector';
import AppBackground from '../components/AppBackground';
import BackgroundColourControls from '../components/BackgroundColourControls';
import FontSizeZoomControl from '../components/FontSizeZoomControl';
import { DEFAULT_GROUP_IMAGE_HEIGHT, MAX_GROUP_IMAGE_DISPLAY_SIZE, isGroupImageBackground } from '../lib/groupDetails';
import { prepareEmbeddedImage } from '../lib/embeddedImage';
import { useUnsavedChangesPrompt } from '../lib/useUnsavedChangesPrompt';
import { backgroundSurfaceColor, useAppBackground, useTheme } from '../themeContext';
import type { AppTheme } from '../theme';
import type { GroupDetails, GroupImageAlignment, GroupImageGradient, GroupImageTint, SetlistGroup, ImageCrop } from '../types';

type GroupEditorScreenProps = {
  group?: SetlistGroup;
  onCancel: () => void;
  onSave: (name: string, details: GroupDetails) => void;
};

export default function GroupEditorScreen({
  group,
  onCancel,
  onSave,
}: GroupEditorScreenProps) {
  const theme = useTheme();
  const background = useAppBackground();
  const styles = useMemo(() => createStyles(theme, background), [theme, background]);
  const [name, setName] = useState(group?.name ?? '');
  const [description, setDescription] = useState(group?.description ?? '');
  const [image, setImage] = useState<string | null>(group?.image ?? null);
  const [imageWidth, setImageWidth] = useState<number | null>(group?.image_width ?? null);
  const [availableWidth, setAvailableWidth] = useState(DEFAULT_GROUP_IMAGE_HEIGHT);
  const [imageHeight, setImageHeight] = useState<number | null>(group?.image_height ?? null);
  const [imageRatio, setImageRatio] = useState<{ uri: string; ratio: number } | null>(null);
  const [imageLayout, setImageLayout] = useState<LayoutRectangle | null>(null);
  const [imageCrop, setImageCrop] = useState<ImageCrop | null>(group?.image_crop ?? null);
  const resizeStart = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const [resizing, setResizing] = useState(false);
  const [imageAlignment, setImageAlignment] = useState<GroupImageAlignment>(group?.image_alignment ?? 'center');
  const [imageTint, setImageTint] = useState<GroupImageTint | null>(group?.image_tint ?? null);
  const [imageGradient, setImageGradient] = useState<GroupImageGradient | null>(group?.image_gradient ?? null);
  const [imageBackground, setImageBackground] = useState(group?.image_background ?? '');
  const [imageBlur, setImageBlur] = useState(group?.image_blur ?? 0);
  const [imageDarkness, setImageDarkness] = useState(group?.image_darkness ?? 0);
  const [imagePanel, setImagePanel] = useState<'overlay' | 'background' | 'gradient' | 'crop' | null>(null);
  const [picking, setPicking] = useState(false);
  const backgroundValid = imageBackground === '' || isGroupImageBackground(imageBackground);
  const originalRatio = imageRatio?.uri === image ? imageRatio.ratio : null;
  const ratio = originalRatio && imageCrop ? originalRatio * imageCrop.width / imageCrop.height : originalRatio;
  const visibleWidth = imageLayout && ratio ? Math.min(imageLayout.width, imageLayout.height * ratio) : 0;
  const visibleHeight = imageLayout && ratio ? Math.min(imageLayout.height, imageLayout.width / ratio) : 0;
  const handleDimensions = useCallback((uri: string, width: number, height: number) => {
    setImageRatio({ uri, ratio: width / height });
  }, []);

  const resizeImage = (width: number) => {
    if (!ratio || !Number.isFinite(width)) return;
    const maxWidth = Math.min(availableWidth, MAX_GROUP_IMAGE_DISPLAY_SIZE, MAX_GROUP_IMAGE_DISPLAY_SIZE * ratio);
    const resizedWidth = Math.max(1, Math.min(maxWidth, Math.round(width)));
    setImageWidth(resizedWidth >= availableWidth ? null : resizedWidth);
    setImageHeight(Math.max(1, Math.min(MAX_GROUP_IMAGE_DISPLAY_SIZE, Math.round(resizedWidth / ratio))));
  };

  const moveResizeHandle = (event: GestureResponderEvent) => {
    const start = resizeStart.current;
    if (!start) return;
    const dx = event.nativeEvent.pageX - start.x;
    const dy = event.nativeEvent.pageY - start.y;
    const scale = 1 + (dx * start.width + dy * start.height) / (start.width ** 2 + start.height ** 2);
    resizeImage(start.width * scale);
  };

  const { runSave } = useUnsavedChangesPrompt({
    snapshot: JSON.stringify({ name, description, image, imageWidth, imageHeight, imageAlignment, imageTint, imageGradient, imageBackground, imageCrop, imageBlur, imageDarkness }),
    canSave: () => name.trim().length > 0 && !picking && backgroundValid,
    save: () => save(),
  });

  const save = () => {
    if (!name.trim() || picking || !backgroundValid) {
      return;
    }
    runSave(
      () => onSave(name, { description: description.trim() ? description : null, image, image_width: imageWidth, image_height: imageHeight, image_alignment: imageAlignment, image_tint: imageTint, image_gradient: imageGradient, image_background: imageBackground || null, image_crop: imageCrop, image_blur: imageBlur, image_darkness: imageDarkness }),
      (error) =>
        Alert.alert(
          group ? 'Save failed' : 'Create failed',
          error instanceof Error ? error.message : 'An unexpected error occurred.',
        ),
    );
  };

  const chooseImage = async () => {
    setImagePanel(null);
    setPicking(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (result.canceled) return;
      const prepared = await prepareEmbeddedImage(result.assets[0]);
      setImageCrop(null);
      setImage(prepared);
    } catch (error) {
      Alert.alert('Could not add image', error instanceof Error ? error.message : 'An unexpected error occurred.');
    } finally {
      setPicking(false);
    }
  };

  const toggleImagePanel = (panel: 'overlay' | 'background' | 'gradient' | 'crop') =>
    setImagePanel((current) => current === panel ? null : panel);

  const toolbarContent = (icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'], label: string, color: string, selected = false) => (
    <>
      <View style={[styles.toolbarIcon, { backgroundColor: color }, selected && styles.toolbarSelectedIcon]}>
        <MaterialCommunityIcons name={icon} size={22} color={theme.colors.on_accent} />
      </View>
      <Text style={styles.toolbarLabel}>{label}</Text>
    </>
  );

  return (
    <SafeAreaView style={styles.screen}>
      <AppBackground />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardArea}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          scrollEnabled={!resizing}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <Text style={styles.label}>Group name</Text>
          <TextInput
            autoFocus
            value={name}
            onChangeText={setName}
            returnKeyType="done"
            placeholder="e.g. The Blue Notes"
            placeholderTextColor={theme.colors.text_secondary}
            style={styles.input}
            accessibilityLabel="Group name"
          />
          <Text style={styles.helpText}>
            Groups organize setlists on the dashboard. Setlists remain on the dashboard if a group is removed.
          </Text>
          <Text style={styles.label}>Description</Text>
          <TextInput
            multiline
            value={description}
            onChangeText={setDescription}
            placeholder="A little about this group..."
            placeholderTextColor={theme.colors.text_secondary}
            style={[styles.input, styles.description]}
            accessibilityLabel="Group description"
          />
          <Text style={styles.label}>Group image</Text>
          {image && <Text style={styles.helpText}>Dashboard preview</Text>}
            <View testID="group-image-preview-container" style={[styles.preview, image && backgroundValid && imageBackground ? { backgroundColor: imageBackground } : null]} onLayout={(event) =>
              setAvailableWidth(Math.max(1, Math.min(MAX_GROUP_IMAGE_DISPLAY_SIZE, Math.round(event.nativeEvent.layout.width - 24))))}>
              {image && <GroupImage uri={image} width={imageWidth}
                height={imageHeight} alignment={imageAlignment} tint={imageTint} gradient={imageGradient} crop={imageCrop}
                blur={imageBlur} darkness={imageDarkness}
                accessibilityLabel="Group image preview" onDimensions={handleDimensions}
                onLayout={(event) => setImageLayout(event.nativeEvent.layout)} />}
              {image && imageLayout && ratio && visibleWidth > 0 && visibleHeight > 0 && (
                <View
                  accessibilityRole="adjustable"
                  accessibilityLabel="Resize group image"
                  accessibilityHint="Drag the corner or use the minus and plus buttons."
                  accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                  onAccessibilityAction={(event) => resizeImage(visibleWidth + (event.nativeEvent.actionName === 'increment' ? 10 : -10))}
                  onStartShouldSetResponder={() => true}
                  onMoveShouldSetResponder={() => true}
                  onResponderTerminationRequest={() => false}
                  onResponderGrant={(event) => {
                    resizeStart.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY, width: visibleWidth, height: visibleHeight };
                    setResizing(true);
                  }}
                  onResponderMove={moveResizeHandle}
                  onResponderRelease={(event) => { moveResizeHandle(event); resizeStart.current = null; setResizing(false); }}
                  onResponderTerminate={() => { resizeStart.current = null; setResizing(false); }}
                  style={[styles.resizeHandle, {
                    left: Math.max(0, imageLayout.x + visibleWidth - 44),
                    top: Math.max(0, imageLayout.y + (imageLayout.height + visibleHeight) / 2 - 44),
                  }]}
                >
                  <MaterialCommunityIcons name="crosshairs" size={30} color={theme.colors.background} style={styles.crosshairOutline} />
                  <MaterialCommunityIcons name="crosshairs" size={24} color={theme.colors.accent_highlight} />
                </View>
              )}
              <ScrollView
                testID="group-image-toolbar"
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.imageToolbar}
                contentContainerStyle={styles.imageToolbarContent}
              >
                <Pressable accessibilityRole="button" accessibilityLabel="Load image"
                  accessibilityHint="Choose an image to add or replace the current image."
                  disabled={picking} onPress={() => void chooseImage()} style={[styles.toolbarButton, picking && styles.disabledButton]}>
                  {toolbarContent('content-save', 'Load', theme.colors.action_edit)}
                </Pressable>
                {image && <>
                <Pressable accessibilityRole="button" accessibilityLabel="Make group image smaller"
                  disabled={!ratio || visibleWidth <= 1} onPress={() => { setImagePanel(null); resizeImage(visibleWidth - 10); }}
                  style={[styles.toolbarButton, (!ratio || visibleWidth <= 1) && styles.disabledButton]}>
                  {toolbarContent('minus', 'Smaller', theme.colors.action_primary)}
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Make group image larger"
                  disabled={!ratio || visibleWidth >= availableWidth} onPress={() => { setImagePanel(null); resizeImage(visibleWidth + 10); }}
                  style={[styles.toolbarButton, (!ratio || visibleWidth >= availableWidth) && styles.disabledButton]}>
                  {toolbarContent('plus', 'Larger', theme.colors.action_primary)}
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Crop image" accessibilityState={{ expanded: imagePanel === 'crop' }} aria-expanded={imagePanel === 'crop'}
                  onPress={() => toggleImagePanel('crop')} style={styles.toolbarButton}>
                  {toolbarContent('crop', 'Crop', theme.colors.action_extra, imagePanel === 'crop')}
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Colour overlay" accessibilityState={{ expanded: imagePanel === 'overlay' }} aria-expanded={imagePanel === 'overlay'}
                  onPress={() => toggleImagePanel('overlay')} style={styles.toolbarButton}>
                  {toolbarContent('palette', 'Filters', theme.colors.action_extra, imagePanel === 'overlay')}
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Background colour" accessibilityState={{ expanded: imagePanel === 'background' }} aria-expanded={imagePanel === 'background'}
                  onPress={() => toggleImagePanel('background')} style={styles.toolbarButton}>
                  {toolbarContent('format-color-fill', 'Fill', theme.colors.action_extra, imagePanel === 'background')}
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Image gradient" accessibilityState={{ expanded: imagePanel === 'gradient' }} aria-expanded={imagePanel === 'gradient'}
                  onPress={() => toggleImagePanel('gradient')}
                  style={styles.toolbarButton}>
                  {toolbarContent('gradient-vertical', 'Gradient', theme.colors.action_extra, imagePanel === 'gradient')}
                </Pressable>
                {(['left', 'center', 'right'] as const).map((alignment) => (
                  <Pressable key={alignment} accessibilityRole="radio" accessibilityLabel={alignment === 'center' ? 'Centre' : alignment === 'left' ? 'Left' : 'Right'}
                    accessibilityState={{ checked: imageAlignment === alignment }} aria-checked={imageAlignment === alignment}
                    onPress={() => { setImagePanel(null); setImageAlignment(alignment); }} style={styles.toolbarButton}>
                    {toolbarContent(alignment === 'left' ? 'format-align-left' : alignment === 'right' ? 'format-align-right' : 'format-align-center',
                      alignment === 'center' ? 'Centre' : alignment === 'left' ? 'Left' : 'Right', theme.colors.action_edit, imageAlignment === alignment)}
                  </Pressable>
                ))}
                <Pressable accessibilityRole="button" accessibilityLabel="Remove image" disabled={picking} onPress={() => {
                  setImage(null);
                  setImageCrop(null);
                  setImageWidth(null);
                  setImageHeight(null);
                  setImageAlignment('center');
                  setImageTint(null);
                  setImageGradient(null);
                  setImageBackground('');
                  setImageBlur(0);
                  setImageDarkness(0);
                  setImagePanel(null);
                }} style={[styles.toolbarButton, picking && styles.disabledButton]}>
                  {toolbarContent('image-remove', 'Remove', theme.colors.action_danger)}
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Reset image size"
                  onPress={() => { setImagePanel(null); setImageWidth(null); setImageHeight(null); }} style={styles.toolbarButton}>
                  {toolbarContent('restore', 'Reset', theme.colors.action_edit)}
                </Pressable>
                </>}
              </ScrollView>
            </View>
          {image && imagePanel === 'crop' && originalRatio && <View style={styles.optionPanel}>
            <View style={styles.optionHeader}>
              <Text style={styles.optionTitle}>Crop image</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close crop editor" onPress={() => setImagePanel(null)} style={styles.closeOptions}>
                <MaterialCommunityIcons name="close" size={22} color={theme.colors.text_primary} />
              </Pressable>
            </View>
            <ImageCropSelector 
              uri={image}
              ratio={originalRatio}
              crop={imageCrop}
              onChange={setImageCrop}
              onInteracting={setResizing}
              onDone={() => setImagePanel(null)}
            />
          </View>}
          {image && (imagePanel === 'overlay' || imagePanel === 'gradient' || imagePanel === 'background') && <View style={styles.optionPanel}>
            <View style={styles.optionHeader}>
              <Text style={styles.optionTitle}>{imagePanel === 'overlay' ? 'Colour filters' : imagePanel === 'gradient' ? 'Gradient' : 'Background colour'}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close image options" onPress={() => setImagePanel(null)} style={styles.closeOptions}>
                <MaterialCommunityIcons name="close" size={22} color={theme.colors.text_primary} />
              </Pressable>
            </View>
            {imagePanel === 'overlay' && <>
            <View style={styles.sizeChoices}>
              {([['None', null], ['Warm', 'warm'], ['Cool', 'cool'], ['Rose', 'rose'], ['Violet', 'violet'], ['Green', 'green'], ['Sepia', 'sepia']] as const).map(([label, tint]) => (
                <Pressable key={label} accessibilityRole="radio" accessibilityState={{ checked: imageTint === tint }}
                  aria-checked={imageTint === tint} onPress={() => { setImageTint(tint); setImagePanel(null); }}
                  style={[styles.sizeChoice, imageTint === tint && styles.selectedChoice]}>
                  <Text style={styles.cancelText}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <FontSizeZoomControl alwaysShowLabel label="Group image softness" value={imageBlur} min={0} max={15} step={1}
              decreaseIcon="minus" increaseIcon="plus" decreaseLabel="Less group image softness" increaseLabel="More group image softness"
              onValueChange={setImageBlur} />
            <FontSizeZoomControl alwaysShowLabel label="Group image darkness" value={imageDarkness} min={0} max={100} step={10}
              decreaseIcon="minus" increaseIcon="plus" decreaseLabel="Less group image darkness" increaseLabel="More group image darkness"
              onValueChange={setImageDarkness} />
            <Pressable accessibilityRole="button" accessibilityLabel="Reset group image softness and darkness"
              onPress={() => { setImageBlur(0); setImageDarkness(0); }} style={styles.sizeChoice}>
              <Text style={styles.cancelText}>Reset softness and darkness</Text>
            </Pressable>
            </>}
            {imagePanel === 'gradient' && <View style={styles.sizeChoices}>
              {([['None', null], ['Dark bottom', 'dark'], ['Dark top', 'dark-top'], ['Light bottom', 'light'], ['Warm bottom', 'warm'], ['Cool bottom', 'cool']] as const).map(([label, gradient]) => (
                <Pressable key={label} accessibilityRole="radio" accessibilityState={{ checked: imageGradient === gradient }}
                  aria-checked={imageGradient === gradient} onPress={() => { setImageGradient(gradient); setImagePanel(null); }}
                  style={[styles.sizeChoice, imageGradient === gradient && styles.selectedChoice]}>
                  <Text style={styles.cancelText}>{label}</Text>
                </Pressable>
              ))}
            </View>}
            {imagePanel === 'background' && <>
              <BackgroundColourControls value={imageBackground} onChange={setImageBackground} onInteracting={setResizing}
                inputLabel="Background colour hex" />
              <Pressable accessibilityRole="button" accessibilityLabel="Done choosing background colour" onPress={() => setImagePanel(null)} style={styles.sizeChoice}>
                <Text style={styles.cancelText}>Done</Text>
              </Pressable>
            </>}
          </View>}
          {image && !backgroundValid && imagePanel !== 'background' &&
            <Text accessibilityRole="alert" style={styles.helpText}>Open Background to enter a colour as #RRGGBB or clear it.</Text>}
          {image && <Text style={styles.helpText}>Drag the crosshair or use − / + to resize. Overlays also cover transparent parts of an image.</Text>}
          {image && imageCrop && <Text style={styles.helpText}>Crop applied. Use Crop to adjust or reset.</Text>}
          <Text style={styles.helpText}>New images are reduced to at most 1024 pixels on their longest side to save storage.</Text>
        </ScrollView>

        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={onCancel} style={styles.cancelButton}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={save}
            disabled={!name.trim() || picking || !backgroundValid}
            style={[styles.saveButton, (!name.trim() || picking || !backgroundValid) && styles.disabledButton]}
          >
            <Text style={styles.saveText}>{group ? 'Save group' : 'Create group'}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (theme: AppTheme, background: ReturnType<typeof useAppBackground>) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  keyboardArea: {
    flex: 1,
  },
  content: {
    padding: 20,
    gap: 10,
  },
  label: {
    color: theme.colors.text_secondary,
    fontSize: 14,
  },
  input: {
    color: theme.colors.text_primary,
    backgroundColor: theme.colors.surface_card,
    borderWidth: 1,
    borderColor: theme.colors.border_contrast,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  helpText: {
    color: theme.colors.text_secondary,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  description: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
  preview: {
    marginLeft: 32,
    marginRight: 24,
    padding: 12,
    borderRadius: 10,
    backgroundColor: backgroundSurfaceColor(theme.colors.surface_card, background),
  },
  resizeHandle: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  crosshairOutline: {
    position: 'absolute',
  },
  imageToolbar: {
    width: '100%',
    flexGrow: 0,
    flexShrink: 0,
    marginTop: 8,
    borderRadius: 10,
    backgroundColor: backgroundSurfaceColor(theme.colors.surface, background),
  },
  imageToolbarContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
    flexWrap: 'nowrap',
    gap: 4,
    padding: 4,
  },
  toolbarButton: {
    width: 54,
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  toolbarIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  optionPanel: {
    marginLeft: 32,
    padding: 12,
    gap: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.colors.accent_highlight,
    backgroundColor: backgroundSurfaceColor(theme.colors.surface_card, background),
  },
  optionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  optionTitle: { color: theme.colors.text_primary, fontSize: 15, fontWeight: '700' },
  closeOptions: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  toolbarSelectedIcon: {
    borderColor: theme.colors.accent_highlight,
  },
  toolbarLabel: {
    color: theme.colors.text_primary,
    fontSize: 10,
    textAlign: 'center',
  },
  sizeChoices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  sizeChoice: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: theme.colors.surface_card,
    borderWidth: 1,
    borderColor: theme.colors.border_contrast,
  },
  selectedChoice: {
    borderColor: theme.colors.accent_highlight,
    backgroundColor: theme.colors.box_active_state,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border_contrast,
    backgroundColor: theme.colors.background,
  },
  cancelButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  cancelText: {
    color: theme.colors.text_secondary,
    fontSize: 15,
  },
  saveButton: {
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: theme.colors.accent_highlight,
    paddingHorizontal: 18,
  },
  saveText: {
    color: theme.colors.background,
    fontWeight: theme.typography.font_weight_bold,
  },
  disabledButton: {
    opacity: 0.45,
  },
});
