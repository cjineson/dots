import React, { useCallback, useMemo, useRef, useState } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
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
import { DEFAULT_GROUP_IMAGE_HEIGHT, DEFAULT_GROUP_IMAGE_SIZE, MAX_GROUP_IMAGE_DISPLAY_SIZE, isGroupImage } from '../lib/groupDetails';
import { useUnsavedChangesPrompt } from '../lib/useUnsavedChangesPrompt';
import { useTheme } from '../themeContext';
import type { AppTheme } from '../theme';
import type { GroupDetails, GroupImageAlignment, SetlistGroup } from '../types';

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
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [name, setName] = useState(group?.name ?? '');
  const [description, setDescription] = useState(group?.description ?? '');
  const [image, setImage] = useState<string | null>(group?.image ?? null);
  const [imageWidth, setImageWidth] = useState<number | null>(group?.image_width ?? null);
  const [availableWidth, setAvailableWidth] = useState(DEFAULT_GROUP_IMAGE_HEIGHT);
  const [imageHeight, setImageHeight] = useState<number | null>(group?.image_height ?? null);
  const [imageRatio, setImageRatio] = useState<{ uri: string; ratio: number } | null>(null);
  const [imageLayout, setImageLayout] = useState<LayoutRectangle | null>(null);
  const resizeStart = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const [resizing, setResizing] = useState(false);
  const [imageAlignment, setImageAlignment] = useState<GroupImageAlignment>(group?.image_alignment ?? 'center');
  const [picking, setPicking] = useState(false);
  const ratio = imageRatio?.uri === image ? imageRatio.ratio : null;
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
    snapshot: JSON.stringify({ name, description, image, imageWidth, imageHeight, imageAlignment }),
    canSave: () => name.trim().length > 0 && !picking,
    save: () => save(),
  });

  const save = () => {
    if (!name.trim() || picking) {
      return;
    }
    runSave(
      () => onSave(name, { description: description.trim() ? description : null, image, image_width: imageWidth, image_height: imageHeight, image_alignment: imageAlignment }),
      (error) =>
        Alert.alert(
          group ? 'Save failed' : 'Create failed',
          error instanceof Error ? error.message : 'An unexpected error occurred.',
        ),
    );
  };

  const chooseImage = async () => {
    setPicking(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (result.canceled) return;
      const asset = result.assets[0];
      const png = asset.mimeType === 'image/png' || asset.fileName?.toLowerCase().endsWith('.png');
      const context = ImageManipulator.manipulate(asset.uri, {
        maxWidth: DEFAULT_GROUP_IMAGE_SIZE, maxHeight: DEFAULT_GROUP_IMAGE_SIZE,
      });
      const rendered = await context.renderAsync();
      const saved = await rendered.saveAsync({ format: png ? SaveFormat.PNG : SaveFormat.JPEG, compress: 0.85, base64: true });
      if (!saved.base64) throw new Error('The image could not be encoded.');
      const data = `data:image/${png ? 'png' : 'jpeg'};base64,${saved.base64}`;
      if (!isGroupImage(data)) throw new Error('The image is too large to save. Please choose another image.');
      setImage(data);
    } catch (error) {
      Alert.alert('Could not add image', error instanceof Error ? error.message : 'An unexpected error occurred.');
    } finally {
      setPicking(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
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
          {image && <>
            <Text style={styles.helpText}>Dashboard preview</Text>
            <View style={styles.preview} onLayout={(event) =>
              setAvailableWidth(Math.max(1, Math.min(MAX_GROUP_IMAGE_DISPLAY_SIZE, Math.round(event.nativeEvent.layout.width - 24))))}>
              <GroupImage uri={image} width={imageWidth}
                height={imageHeight} alignment={imageAlignment}
                accessibilityLabel="Group image preview" onDimensions={handleDimensions}
                onLayout={(event) => setImageLayout(event.nativeEvent.layout)} />
              {imageLayout && ratio && visibleWidth > 0 && visibleHeight > 0 && (
                <View
                  accessibilityRole="adjustable"
                  accessibilityLabel="Resize group image"
                  accessibilityHint="Drag the corner or use the smaller and larger buttons."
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
                  <MaterialCommunityIcons name="resize-bottom-right" size={23} color={theme.colors.on_accent} />
                </View>
              )}
            </View>
            <Text style={styles.helpText}>Drag the highlighted corner to resize the image. Its proportions are preserved and its width fits the available space.</Text>
            <View style={styles.sizeChoices}>
              <Pressable accessibilityRole="button" accessibilityLabel="Make group image smaller"
                disabled={!ratio || visibleWidth <= 1} onPress={() => resizeImage(visibleWidth - 10)}
                style={styles.sizeChoice}><Text style={styles.cancelText}>Smaller</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Make group image larger"
                disabled={!ratio || visibleWidth >= availableWidth} onPress={() => resizeImage(visibleWidth + 10)}
                style={styles.sizeChoice}><Text style={styles.cancelText}>Larger</Text></Pressable>
            </View>
            <Text style={styles.label}>Alignment</Text>
            <View style={styles.sizeChoices}>
              {(['left', 'center', 'right'] as const).map((alignment) => (
                <Pressable key={alignment} accessibilityRole="radio" accessibilityState={{ checked: imageAlignment === alignment }} aria-checked={imageAlignment === alignment}
                  onPress={() => setImageAlignment(alignment)} style={[styles.sizeChoice, imageAlignment === alignment && styles.selectedChoice]}>
                  <Text style={styles.cancelText}>{alignment === 'center' ? 'Centre' : alignment === 'left' ? 'Left' : 'Right'}</Text>
                </Pressable>
              ))}
            </View>
          </>}
          <Text style={styles.helpText}>New images are reduced to at most 1024 pixels on their longest side to save storage.</Text>
          <Pressable accessibilityRole="button" disabled={picking} onPress={() => void chooseImage()} style={styles.imageButton}>
            <Text style={styles.cancelText}>{picking ? 'Preparing image...' : image ? 'Change image' : 'Add image'}</Text>
          </Pressable>
          {image && <Pressable accessibilityRole="button" disabled={picking} onPress={() => {
            setImage(null);
            setImageWidth(null);
            setImageHeight(null);
            setImageAlignment('center');
          }} style={styles.imageButton}>
            <Text style={styles.cancelText}>Remove image</Text>
          </Pressable>}
        </ScrollView>

        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={onCancel} style={styles.cancelButton}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={save}
            disabled={!name.trim() || picking}
            style={[styles.saveButton, (!name.trim() || picking) && styles.disabledButton]}
          >
            <Text style={styles.saveText}>{group ? 'Save group' : 'Create group'}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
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
    padding: 12,
    borderRadius: 10,
    backgroundColor: theme.colors.surface_card,
  },
  resizeHandle: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.accent_highlight,
    borderColor: theme.colors.background,
    borderWidth: 2,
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
  imageButton: {
    minHeight: 44,
    alignSelf: 'flex-start',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: theme.colors.surface_card,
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
