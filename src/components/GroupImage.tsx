import React, { useEffect, useState } from 'react';
import { Image } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { groupImageDisplayStyle } from '../lib/groupDetails';
import type { GroupImageAlignment } from '../types';

type Props = {
  uri: string;
  width?: number | null;
  height?: number | null;
  alignment?: GroupImageAlignment | null;
  accessibilityLabel: string;
  onDimensions?: (uri: string, width: number, height: number) => void;
  onLayout?: (event: LayoutChangeEvent) => void;
};

export default function GroupImage({ uri, width, height, alignment, accessibilityLabel, onDimensions, onLayout }: Props) {
  const [dimensions, setDimensions] = useState<{ uri: string; ratio: number } | null>(null);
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
  return (
    <Image
      source={{ uri }}
      style={groupImageDisplayStyle(width, height, alignment, dimensions?.uri === uri ? dimensions.ratio : undefined)}
      resizeMode="contain"
      accessibilityLabel={accessibilityLabel}
      onLayout={onLayout}
    />
  );
}
