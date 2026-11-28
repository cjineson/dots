import React, { useState } from 'react';
import { View, Pressable, StyleSheet, Image } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ImageCrop } from '../types';

type Props = {
  uri: string;
  imageWidth: number;
  imageHeight: number;
  crop: ImageCrop | null;
  onChange: (crop: ImageCrop | null) => void;
  onDone: () => void;
};

const MIN_SIZE = 30;

export default function ImageCropSelector({ uri, imageWidth, imageHeight, crop, onChange, onDone }: Props) {
  const [dragging, setDragging] = useState<'move' | 'resize-se' | 'resize-nw' | null>(null);
  const [startState, setStartState] = useState<{ x: number; y: number; crop: ImageCrop } | null>(null);

  const currentCrop = crop || { x: 0, y: 0, width: imageWidth, height: imageHeight };
  const displayScale = 300 / Math.max(imageWidth, imageHeight);
  const displayWidth = imageWidth * displayScale;
  const displayHeight = imageHeight * displayScale;

  const handlePointerDown = (type: 'move' | 'resize-se' | 'resize-nw', event: any) => {
    setDragging(type);
    setStartState({ x: event.nativeEvent.pageX, y: event.nativeEvent.pageY, crop: currentCrop });
  };

  const handlePointerMove = (event: any) => {
    if (!dragging || !startState) return;

    const dx = (event.nativeEvent.pageX - startState.x) / displayScale;
    const dy = (event.nativeEvent.pageY - startState.y) / displayScale;
    const newCrop = { ...startState.crop };

    if (dragging === 'move') {
      newCrop.x = Math.max(0, Math.min(imageWidth - newCrop.width, startState.crop.x + dx));
      newCrop.y = Math.max(0, Math.min(imageHeight - newCrop.height, startState.crop.y + dy));
    } else if (dragging === 'resize-se') {
      newCrop.width = Math.max(MIN_SIZE, Math.min(imageWidth - newCrop.x, startState.crop.width + dx));
      newCrop.height = Math.max(MIN_SIZE, Math.min(imageHeight - newCrop.y, startState.crop.height + dy));
    } else if (dragging === 'resize-nw') {
      const newWidth = Math.max(MIN_SIZE, Math.min(startState.crop.width - dx, startState.crop.x + startState.crop.width));
      const newHeight = Math.max(MIN_SIZE, Math.min(startState.crop.height - dy, startState.crop.y + startState.crop.height));
      newCrop.x = startState.crop.x + (startState.crop.width - newWidth);
      newCrop.y = startState.crop.y + (startState.crop.height - newHeight);
      newCrop.width = newWidth;
      newCrop.height = newHeight;
    }

    onChange(newCrop);
  };

  const handlePointerUp = () => {
    setDragging(null);
    setStartState(null);
  };

  const cropX = currentCrop.x * displayScale;
  const cropY = currentCrop.y * displayScale;
  const cropWidth = currentCrop.width * displayScale;
  const cropHeight = currentCrop.height * displayScale;

  const handleReset = () => onChange(null);

  return (
    <View style={styles.container}>
      <View
        style={[styles.cropBox, { width: displayWidth, height: displayHeight }]}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => dragging !== null}
        onResponderMove={handlePointerMove}
        onResponderRelease={handlePointerUp}
        onResponderTerminate={handlePointerUp}
      >
        <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />

        <View style={styles.cropAreaMask}>
          <View style={[styles.darkOverlay, { width: cropX, height: displayHeight }]} />
          <View style={[styles.darkOverlay, { width: displayWidth - cropX - cropWidth, height: displayHeight, marginLeft: cropWidth }]} />
          <View style={[styles.darkOverlay, { width: displayWidth, height: cropY, position: 'absolute', top: 0 }]} />
          <View style={[styles.darkOverlay, { width: displayWidth, height: displayHeight - cropY - cropHeight, position: 'absolute', bottom: 0 }]} />
        </View>

        <Pressable
          onStartShouldSetResponder={() => true}
          onResponderGrant={(e) => handlePointerDown('move', e)}
          onResponderMove={handlePointerMove}
          onResponderRelease={handlePointerUp}
          style={[
            styles.cropFrame,
            {
              left: cropX,
              top: cropY,
              width: cropWidth,
              height: cropHeight,
            },
          ]}
        >
          <View style={styles.gripperNW}>
            <MaterialCommunityIcons name="circle" size={12} color="white" />
          </View>
          <View style={styles.gripperSE}>
            <MaterialCommunityIcons name="circle" size={12} color="white" />
          </View>
        </Pressable>

        <Pressable
          onStartShouldSetResponder={() => true}
          onResponderGrant={(e) => handlePointerDown('resize-nw', e)}
          onResponderMove={handlePointerMove}
          onResponderRelease={handlePointerUp}
          style={[
            styles.resizeHandle,
            {
              left: cropX - 12,
              top: cropY - 12,
            },
          ]}
        >
          <MaterialCommunityIcons name="circle" size={24} color="white" />
        </Pressable>

        <Pressable
          onStartShouldSetResponder={() => true}
          onResponderGrant={(e) => handlePointerDown('resize-se', e)}
          onResponderMove={handlePointerMove}
          onResponderRelease={handlePointerUp}
          style={[
            styles.resizeHandle,
            {
              right: displayWidth - cropX - cropWidth - 12,
              bottom: displayHeight - cropY - cropHeight - 12,
            },
          ]}
        >
          <MaterialCommunityIcons name="circle" size={24} color="white" />
        </Pressable>
      </View>

      <View style={styles.buttonRow}>
        <Pressable
          onPress={handleReset}
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
        >
          <MaterialCommunityIcons name="reload" size={18} color="white" />
        </Pressable>
        <Pressable
          onPress={onDone}
          style={({ pressed }) => [styles.button, styles.buttonPrimary, pressed && styles.buttonPressed]}
        >
          <MaterialCommunityIcons name="check" size={18} color="white" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  cropBox: {
    position: 'relative',
    backgroundColor: '#000',
    borderWidth: 1,
    borderColor: '#666',
  },
  imageBorder: {
    ...StyleSheet.absoluteFill,
    borderWidth: 1,
    borderColor: '#888',
  },
  cropAreaMask: {
    position: 'absolute',
    pointerEvents: 'none',
  },
  darkOverlay: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  cropFrame: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: '#4FC3F7',
  },
  gripperNW: {
    position: 'absolute',
    top: -6,
    left: -6,
  },
  gripperSE: {
    position: 'absolute',
    bottom: -6,
    right: -6,
  },
  resizeHandle: {
    position: 'absolute',
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 8,
  },
  button: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: '#666',
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonPrimary: {
    backgroundColor: '#4FC3F7',
  },
  buttonPressed: {
    opacity: 0.7,
  },
});
