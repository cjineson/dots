import React, { useRef, useState } from 'react';
import { View, Pressable, StyleSheet, Image, Text } from 'react-native';
import type { GestureResponderEvent } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { moveImageCrop } from '../lib/groupDetails';
import { useTheme } from '../themeContext';
import type { ImageCrop } from '../types';

type Props = {
  uri: string;
  ratio: number;
  crop: ImageCrop | null;
  onChange: (crop: ImageCrop | null) => void;
  onInteracting: (interacting: boolean) => void;
  onDone: () => void;
};

type Mode = 'move' | 'resize-se' | 'resize-nw';
const FULL_IMAGE: ImageCrop = { x: 0, y: 0, width: 1, height: 1 };
const HANDLE_SIZE = 44;

export default function ImageCropSelector({ uri, ratio, crop, onChange, onInteracting, onDone }: Props) {
  const [availableWidth, setAvailableWidth] = useState(0);
  const theme = useTheme();
  const drag = useRef<{ mode: Mode; x: number; y: number; crop: ImageCrop } | null>(null);
  const currentCrop = crop ?? FULL_IMAGE;
  const displayWidth = Math.min(300, availableWidth, 300 * ratio);
  const displayHeight = displayWidth / ratio;

  const grant = (mode: Mode, event: GestureResponderEvent) => {
    drag.current = { mode, x: event.nativeEvent.pageX, y: event.nativeEvent.pageY, crop: currentCrop };
    onInteracting(true);
  };
  const move = (event: GestureResponderEvent) => {
    const start = drag.current;
    if (!start || displayWidth <= 0 || displayHeight <= 0) return;
    onChange(moveImageCrop(start.crop, start.mode,
      (event.nativeEvent.pageX - start.x) / displayWidth,
      (event.nativeEvent.pageY - start.y) / displayHeight));
  };
  const finish = () => {
    drag.current = null;
    onInteracting(false);
  };
  const responders = (mode: Mode) => ({
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (event: GestureResponderEvent) => grant(mode, event),
    onResponderMove: move,
    onResponderRelease: (event: GestureResponderEvent) => { move(event); finish(); },
    onResponderTerminate: finish,
  });
  const x = currentCrop.x * displayWidth;
  const y = currentCrop.y * displayHeight;
  const width = currentCrop.width * displayWidth;
  const height = currentCrop.height * displayHeight;
  const handlePosition = (position: number, limit: number) =>
    Math.max(0, Math.min(Math.max(0, limit - HANDLE_SIZE), position - HANDLE_SIZE / 2));

  return (
    <View style={styles.container} onLayout={(event) => setAvailableWidth(event.nativeEvent.layout.width)}>
      <Text style={{ color: theme.colors.text_secondary }}>Drag the corners to crop, or drag inside the frame to move it.</Text>
      {displayWidth > 0 && <View style={[styles.cropBox, { width: displayWidth, height: displayHeight }]}>
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="stretch" />
        <View pointerEvents="none" style={[styles.overlay, { left: 0, top: 0, width: displayWidth, height: y }]} />
        <View pointerEvents="none" style={[styles.overlay, { left: 0, top: y + height, width: displayWidth, height: displayHeight - y - height }]} />
        <View pointerEvents="none" style={[styles.overlay, { left: 0, top: y, width: x, height }]} />
        <View pointerEvents="none" style={[styles.overlay, { left: x + width, top: y, width: displayWidth - x - width, height }]} />
        <View {...responders('move')} testID="crop-selection" accessibilityLabel="Move crop selection"
          style={[styles.cropFrame, { left: x, top: y, width, height }]} />
        <View {...responders('resize-nw')} accessibilityLabel="Resize crop from top left"
          style={[styles.resizeHandle, { left: handlePosition(x, displayWidth), top: handlePosition(y, displayHeight) }]}>
          <MaterialCommunityIcons name="circle" size={20} color="white" />
        </View>
        <View {...responders('resize-se')} accessibilityLabel="Resize crop from bottom right"
          style={[styles.resizeHandle, { left: handlePosition(x + width, displayWidth), top: handlePosition(y + height, displayHeight) }]}>
          <MaterialCommunityIcons name="circle" size={20} color="white" />
        </View>
      </View>}
      <View style={styles.buttonRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Reset crop" onPress={() => onChange(null)}
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}>
          <MaterialCommunityIcons name="reload" size={18} color="white" />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Done cropping" onPress={onDone}
          style={({ pressed }) => [styles.button, styles.buttonPrimary, pressed && styles.buttonPressed]}>
          <MaterialCommunityIcons name="check" size={18} color="white" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  cropBox: { position: 'relative', backgroundColor: '#1a1a1a', alignSelf: 'center' },
  overlay: { position: 'absolute', backgroundColor: 'rgba(0, 0, 0, 0.6)' },
  cropFrame: { position: 'absolute', borderWidth: 2, borderColor: 'white' },
  resizeHandle: { position: 'absolute', width: HANDLE_SIZE, height: HANDLE_SIZE, justifyContent: 'center', alignItems: 'center' },
  buttonRow: { flexDirection: 'row', gap: 8 },
  button: { flex: 1, minHeight: 44, padding: 12, borderRadius: 6, backgroundColor: '#333', justifyContent: 'center', alignItems: 'center' },
  buttonPrimary: { backgroundColor: '#007AFF' },
  buttonPressed: { opacity: 0.6 },
});
