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
  const displayWidth = Math.max(0, Math.min(300, availableWidth - HANDLE_SIZE, 300 * ratio));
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
  const inset = HANDLE_SIZE / 2;

  return (
    <View style={styles.container} onLayout={(event) => setAvailableWidth(event.nativeEvent.layout.width)}>
      <Text style={{ color: theme.colors.text_secondary }}>Drag the corners to crop, or drag inside the frame to move it.</Text>
      {displayWidth > 0 && <View style={[styles.cropBox, { width: displayWidth + HANDLE_SIZE, height: displayHeight + HANDLE_SIZE }]}>
        <Image source={{ uri }} style={{ position: 'absolute', left: inset, top: inset, width: displayWidth, height: displayHeight }} resizeMode="stretch" />
        <View pointerEvents="none" style={[styles.overlay, { left: inset, top: inset, width: displayWidth, height: y }]} />
        <View pointerEvents="none" style={[styles.overlay, { left: inset, top: inset + y + height, width: displayWidth, height: displayHeight - y - height }]} />
        <View pointerEvents="none" style={[styles.overlay, { left: inset, top: inset + y, width: x, height }]} />
        <View pointerEvents="none" style={[styles.overlay, { left: inset + x + width, top: inset + y, width: displayWidth - x - width, height }]} />
        <View {...responders('move')} testID="crop-selection" accessibilityLabel="Move crop selection"
          style={[styles.cropFrame, { left: inset + x, top: inset + y, width, height }]} />
        <View {...responders('resize-nw')} accessibilityLabel="Resize crop from top left"
          style={[styles.resizeHandle, { left: x, top: y }]}>
          <MaterialCommunityIcons name="circle" size={20} color="white" />
        </View>
        <View {...responders('resize-se')} accessibilityLabel="Resize crop from bottom right"
          style={[styles.resizeHandle, { left: x + width, top: y + height }]}>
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
  cropBox: { position: 'relative', alignSelf: 'center' },
  overlay: { position: 'absolute', backgroundColor: 'rgba(0, 0, 0, 0.6)' },
  cropFrame: { position: 'absolute', borderWidth: 2, borderColor: 'white' },
  resizeHandle: { position: 'absolute', width: HANDLE_SIZE, height: HANDLE_SIZE, justifyContent: 'center', alignItems: 'center' },
  buttonRow: { flexDirection: 'row', gap: 8 },
  button: { flex: 1, minHeight: 44, padding: 12, borderRadius: 6, backgroundColor: '#333', justifyContent: 'center', alignItems: 'center' },
  buttonPrimary: { backgroundColor: '#007AFF' },
  buttonPressed: { opacity: 0.6 },
});
