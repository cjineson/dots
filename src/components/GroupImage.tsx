import React, { useEffect, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Image, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { GROUP_IMAGE_GRADIENTS, GROUP_IMAGE_TINTS, groupImageDisplayStyle } from '../lib/groupDetails';
import type { GroupImageAlignment, GroupImageGradient, GroupImageTint, ImageCrop } from '../types';

type Props = {
  uri: string;
  width?: number | null;
  height?: number | null;
  alignment?: GroupImageAlignment | null;
  tint?: GroupImageTint | null;
  gradient?: GroupImageGradient | null;
  crop?: ImageCrop | null;
  accessibilityLabel: string;
  onDimensions?: (uri: string, width: number, height: number) => void;
  onLayout?: (event: LayoutChangeEvent) => void;
};

export default function GroupImage({ uri, width, height, alignment, tint, gradient, crop, accessibilityLabel, onDimensions, onLayout }: Props) {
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
  
  const effectiveRatio = crop && ratio ? (crop.width / crop.height) : ratio;
  
  const visibleHeight = effectiveRatio ? Math.min(layout.height, layout.width / effectiveRatio) : 0;
  const overlayStyle = { position: 'absolute' as const, left: 0, right: 0, top: (layout.height - visibleHeight) / 2, height: visibleHeight };
  
  if (crop && ratio) {
    const scaleFactor = layout.width / crop.width;
    const imgWidth = layout.width / scaleFactor * ratio;
    const imgHeight = layout.height / scaleFactor * (crop.height / crop.width);
    
    return (
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel}
        style={groupImageDisplayStyle(width, height, alignment, effectiveRatio)}
        onLayout={(event) => {
          setLayout({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height });
          onLayout?.(event);
        }}
      >
        <View style={{ width: '100%', height: '100%', overflow: 'hidden' }}>
          <Image 
            source={{ uri }}
            style={{
              width: (crop.width / crop.height) * layout.height / scaleFactor,
              height: layout.height / scaleFactor,
              marginLeft: -crop.x / scaleFactor,
              marginTop: -crop.y / scaleFactor,
            }}
            resizeMode="contain"
            accessible={false}
          />
        </View>
        {visibleHeight > 0 && tint && <View pointerEvents="none" testID="group-image-tint"
          style={[overlayStyle, { backgroundColor: GROUP_IMAGE_TINTS[tint] }]} />}
        {visibleHeight > 0 && gradient && <LinearGradient pointerEvents="none" testID="group-image-gradient"
          colors={GROUP_IMAGE_GRADIENTS[gradient]} style={overlayStyle} />}
      </View>
    );
  }

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={groupImageDisplayStyle(width, height, alignment, ratio)}
      onLayout={(event) => {
        setLayout({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height });
        onLayout?.(event);
      }}
    >
      <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="contain" accessible={false} />
      {visibleHeight > 0 && tint && <View pointerEvents="none" testID="group-image-tint"
        style={[overlayStyle, { backgroundColor: GROUP_IMAGE_TINTS[tint] }]} />}
      {visibleHeight > 0 && gradient && <LinearGradient pointerEvents="none" testID="group-image-gradient"
        colors={GROUP_IMAGE_GRADIENTS[gradient]} style={overlayStyle} />}
    </View>
  );
}
