import React, { useEffect, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Image, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { GROUP_IMAGE_GRADIENTS, GROUP_IMAGE_TINTS, groupImageDisplayStyle } from '../lib/groupDetails';
import type { GroupImageAlignment, GroupImageGradient, GroupImageTint } from '../types';

type Props = {
  uri: string;
  width?: number | null;
  height?: number | null;
  alignment?: GroupImageAlignment | null;
  tint?: GroupImageTint | null;
  gradient?: GroupImageGradient | null;
  background?: string | null;
  accessibilityLabel: string;
  onDimensions?: (uri: string, width: number, height: number) => void;
  onLayout?: (event: LayoutChangeEvent) => void;
};

export default function GroupImage({ uri, width, height, alignment, tint, gradient, background, accessibilityLabel, onDimensions, onLayout }: Props) {
  const [dimensions, setDimensions] = useState<{ uri: string; ratio: number } | null>(null);
  const [layout, setLayout] = useState({ width: 0, height: 0 });
  useEffect(() => {
    let active = true;
    Image.getSize(uri, (imageWidth, imageHeight) => {
      if (active && imageWidth > 0 && imageHeight > 0) {
        setDimensions({ uri, ratio: imageWidth / imageHeight });
        onDimensions?.(uri, imageWidth, imageHeight);
      }
    }, (error) => {
      if (active) console.warn('Could not measure group image', error);
    });
    return () => { active = false; };
  }, [uri, onDimensions]);
  const ratio = dimensions?.uri === uri ? dimensions.ratio : undefined;
  const visibleHeight = ratio ? Math.min(layout.height, layout.width / ratio) : 0;
  const overlayStyle = { position: 'absolute' as const, left: 0, right: 0, top: (layout.height - visibleHeight) / 2, height: visibleHeight };
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={groupImageDisplayStyle(width, height, alignment, dimensions?.uri === uri ? dimensions.ratio : undefined)}
      onLayout={(event) => {
        setLayout({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height });
        onLayout?.(event);
      }}
    >
      {visibleHeight > 0 && background && <View pointerEvents="none" testID="group-image-background"
        style={[overlayStyle, { backgroundColor: background }]} />}
      <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="contain" accessible={false} />
      {visibleHeight > 0 && tint && <View pointerEvents="none" testID="group-image-tint"
        style={[overlayStyle, { backgroundColor: GROUP_IMAGE_TINTS[tint] }]} />}
      {visibleHeight > 0 && gradient && <LinearGradient pointerEvents="none" testID="group-image-gradient"
        colors={GROUP_IMAGE_GRADIENTS[gradient]} style={overlayStyle} />}
    </View>
  );
}
