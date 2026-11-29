import React, { useEffect, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Image, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { DEFAULT_GROUP_IMAGE_HEIGHT, GROUP_IMAGE_GRADIENTS, GROUP_IMAGE_TINTS, groupImageDisplayStyle } from '../lib/groupDetails';
import type { GroupImageAlignment, GroupImageGradient, GroupImageTint, ImageCrop } from '../types';

type Props = {
  uri: string;
  width?: number | null;
  height?: number | null;
  alignment?: GroupImageAlignment | null;
  tint?: GroupImageTint | null;
  gradient?: GroupImageGradient | null;
  crop?: ImageCrop | null;
  blur?: number | null;
  darkness?: number | null;
  accessibilityLabel: string;
  onDimensions?: (uri: string, width: number, height: number) => void;
  onLayout?: (event: LayoutChangeEvent) => void;
};

export default function GroupImage({ uri, width, height, alignment, tint, gradient, crop, blur = 0, darkness = 0, accessibilityLabel, onDimensions, onLayout }: Props) {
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
  
  const effectiveRatio = crop && ratio ? ratio * crop.width / crop.height : ratio;
  
  const visibleHeight = effectiveRatio ? Math.min(layout.height, layout.width / effectiveRatio) : 0;
  const overlayStyle = { position: 'absolute' as const, left: 0, right: 0, top: (layout.height - visibleHeight) / 2, height: visibleHeight };
  
  if (crop && ratio) {
    const visibleWidth = Math.min(layout.width, layout.height * (effectiveRatio ?? ratio));
    const scale = visibleWidth / crop.width;
    const imageStyle = { position: 'absolute' as const, width: scale, height: scale / ratio,
      left: -crop.x * scale, top: -crop.y * scale / ratio };
    
    return (
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel}
        style={[groupImageDisplayStyle(width, height, alignment, effectiveRatio),
          layout.width > 0 && effectiveRatio ? { height: Math.min(height ?? DEFAULT_GROUP_IMAGE_HEIGHT, layout.width / effectiveRatio) } : null]}
        onLayout={(event) => {
          setLayout({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height });
          onLayout?.(event);
        }}
      >
        <View testID="group-image-crop-viewport" style={{ position: 'absolute', left: (layout.width - visibleWidth) / 2, top: (layout.height - visibleHeight) / 2,
          width: visibleWidth, height: visibleHeight, overflow: 'hidden' }}>
          <Image testID="group-image-crop-content"
            source={{ uri }}
            style={imageStyle}
            blurRadius={blur ?? 0}
            resizeMode="stretch"
            accessible={false}
          />
          {!!darkness && <Image testID="group-image-darkness" source={{ uri }} blurRadius={blur ?? 0}
            style={[imageStyle, { tintColor: '#000000', opacity: darkness / 100 }]} resizeMode="stretch" accessible={false} />}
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
      <Image testID="group-image-content" source={{ uri }} blurRadius={blur ?? 0} style={{ width: '100%', height: '100%' }} resizeMode="contain" accessible={false} />
      {!!darkness && <Image testID="group-image-darkness" source={{ uri }} blurRadius={blur ?? 0}
        style={{ position: 'absolute', width: '100%', height: '100%', tintColor: '#000000', opacity: darkness / 100 }}
        resizeMode="contain" accessible={false} />}
      {visibleHeight > 0 && tint && <View pointerEvents="none" testID="group-image-tint"
        style={[overlayStyle, { backgroundColor: GROUP_IMAGE_TINTS[tint] }]} />}
      {visibleHeight > 0 && gradient && <LinearGradient pointerEvents="none" testID="group-image-gradient"
        colors={GROUP_IMAGE_GRADIENTS[gradient]} style={overlayStyle} />}
    </View>
  );
}
