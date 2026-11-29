import React, { useState, useEffect } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Image, StyleSheet, View, useWindowDimensions, ScaledSize } from 'react-native';
import { useAppBackground, useTheme } from '../themeContext';
import type { AppBackgroundGradient } from '../lib/settings';

const GRADIENTS: Record<Exclude<AppBackgroundGradient, 'none'>, readonly [string, string]> = {
  dark: ['transparent', '#000000'],
  light: ['transparent', '#FFFFFF'],
  warm: ['transparent', '#FF8C32'],
  cool: ['transparent', '#3278FF'],
};

export default function AppBackground({ colorOverride, positionOverride, blurOverride, darknessOverride, preview = false }: {
  colorOverride?: string | null;
  positionOverride?: { x: number; y: number };
  blurOverride?: number;
  darknessOverride?: number;
  preview?: boolean;
} = {}) {
  const { backgroundColor: savedColor, backgroundGradient, backgroundImage, backgroundImageBlur, backgroundImageDarkness, backgroundImageScale, backgroundImageX, backgroundImageY } = useAppBackground();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const windowSize = useWindowDimensions();
  const backgroundColor = colorOverride === undefined ? savedColor : colorOverride;
  const theme = useTheme();

  useEffect(() => {
    setSize({ width: windowSize.width, height: windowSize.height });
  }, [windowSize.width, windowSize.height]);

  const blur = (blurOverride ?? backgroundImageBlur) * (preview ? size.width / Math.max(1, windowSize.width) : 1);
  const darkness = darknessOverride ?? backgroundImageDarkness;
  const imageStyle = [StyleSheet.absoluteFill, { transform: [
    { translateX: (positionOverride?.x ?? backgroundImageX) * size.width / 100 },
    { translateY: (positionOverride?.y ?? backgroundImageY) * size.height / 100 },
    { scale: backgroundImageScale / 100 },
  ] }];
  if (!backgroundColor && backgroundGradient === 'none' && !backgroundImage) return null;
  return (
    <View pointerEvents="none" testID={preview ? 'app-background-preview-layer' : 'app-background'}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setSize((current) => current.width === width && current.height === height ? current : { width, height });
      }}
      style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: backgroundColor ?? theme.colors.background }]}>
      {backgroundImage && <>
        <Image testID={preview ? 'app-background-preview-image' : 'app-background-image'} source={{ uri: backgroundImage }} resizeMode="contain"
          blurRadius={blur} style={imageStyle} />
        {darkness > 0 && <Image testID={preview ? 'app-background-preview-darkness' : 'app-background-darkness'}
          source={{ uri: backgroundImage }} resizeMode="contain" blurRadius={blur} accessible={false}
          style={[...imageStyle, { tintColor: '#000000', opacity: darkness / 100 }]} />}
      </>}
      {backgroundGradient !== 'none' && <LinearGradient testID={preview ? 'app-background-preview-gradient' : 'app-background-gradient'} colors={GRADIENTS[backgroundGradient]} style={StyleSheet.absoluteFill} />}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.background, opacity: 0.7 }]} />
    </View>
  );
}
