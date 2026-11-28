import React from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Image, StyleSheet, View } from 'react-native';
import { useAppBackground, useTheme } from '../themeContext';
import type { AppBackgroundGradient } from '../lib/settings';

const GRADIENTS: Record<Exclude<AppBackgroundGradient, 'none'>, readonly [string, string]> = {
  dark: ['transparent', '#000000'],
  light: ['transparent', '#FFFFFF'],
  warm: ['transparent', '#FF8C32'],
  cool: ['transparent', '#3278FF'],
};

export default function AppBackground({ colorOverride }: { colorOverride?: string | null } = {}) {
  const { backgroundColor: savedColor, backgroundGradient, backgroundImage, backgroundImageScale } = useAppBackground();
  const backgroundColor = colorOverride === undefined ? savedColor : colorOverride;
  const theme = useTheme();
  if (!backgroundColor && backgroundGradient === 'none' && !backgroundImage) return null;
  return (
    <View pointerEvents="none" testID="app-background" style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: backgroundColor ?? theme.colors.background }]}>
      {backgroundImage && <Image testID="app-background-image" source={{ uri: backgroundImage }} resizeMode="contain"
        style={[StyleSheet.absoluteFill, { transform: [{ scale: backgroundImageScale / 100 }] }]} />}
      {backgroundGradient !== 'none' && <LinearGradient testID="app-background-gradient" colors={GRADIENTS[backgroundGradient]} style={StyleSheet.absoluteFill} />}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.background, opacity: 0.7 }]} />
    </View>
  );
}
