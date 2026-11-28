import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';
import type { GestureResponderEvent } from 'react-native';
import { useTheme } from '../themeContext';

type Hsv = { h: number; s: number; v: number };

function toHex({ h, s, v }: Hsv): string {
  const c = v * s;
  const x = c * (1 - Math.abs((h / 60) % 2 - 1));
  const m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] :
    h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return `#${[r, g, b].map((n) => Math.round((n + m) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

function fromHex(hex: string): Hsv {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return { h: 0, s: 0, v: 1 };
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const hue = delta === 0 ? 0 : max === r ? 60 * (((g - b) / delta) % 6) :
    max === g ? 60 * ((b - r) / delta + 2) : 60 * ((r - g) / delta + 4);
  return { h: (hue + 360) % 360, s: max === 0 ? 0 : delta / max, v: max };
}

type Props = {
  color: string;
  onChange: (color: string) => void;
  onInteracting: (interacting: boolean) => void;
};

export default function BackgroundColourPicker({ color, onChange, onInteracting }: Props) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme.colors.text_primary, theme.colors.background), [theme]);
  const [hsv, setHsv] = useState(() => fromHex(color));
  const current = useRef(hsv);
  const pendingEmitted = useRef(new Set<string>());
  const areaRef = useRef<React.ComponentRef<typeof View>>(null);
  const hueRef = useRef<React.ComponentRef<typeof View>>(null);
  const bounds = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const gesture = useRef<{ x: number; y: number; active: boolean } | null>(null);

  useLayoutEffect(() => {
    if (pendingEmitted.current.has(color)) {
      pendingEmitted.current.clear();
    } else if (/^#[0-9a-f]{6}$/i.test(color)) {
      const next = fromHex(color);
      current.current = next;
      setHsv(next);
    }
  }, [color]);

  const update = (kind: 'area' | 'hue', x: number, y: number) => {
    const box = bounds.current;
    if (!box || box.width <= 0 || box.height <= 0) return;
    const horizontal = Math.max(0, Math.min(1, (x - box.x) / box.width));
    const vertical = Math.max(0, Math.min(1, (y - box.y) / box.height));
    const next = kind === 'hue'
      ? { ...current.current, h: Math.min(359.99, horizontal * 360) }
      : { ...current.current, s: horizontal, v: 1 - vertical };
    current.current = next;
    setHsv(next);
    const hex = toHex(next);
    if (hex !== color) {
      pendingEmitted.current.add(hex);
      onChange(hex);
    }
  };
  const grant = (kind: 'area' | 'hue', event: GestureResponderEvent) => {
    const { pageX, pageY } = event.nativeEvent;
    const currentGesture = { x: pageX, y: pageY, active: true };
    gesture.current = currentGesture;
    bounds.current = null;
    onInteracting(true);
    (kind === 'area' ? areaRef : hueRef).current?.measureInWindow((x, y, width, height) => {
      if (gesture.current !== currentGesture) return;
      bounds.current = { x, y, width, height };
      update(kind, currentGesture.x, currentGesture.y);
      if (!currentGesture.active) {
        bounds.current = null;
        gesture.current = null;
      }
    });
  };
  const move = (kind: 'area' | 'hue', event: GestureResponderEvent) => {
    if (!gesture.current) return;
    gesture.current.x = event.nativeEvent.pageX;
    gesture.current.y = event.nativeEvent.pageY;
    update(kind, gesture.current.x, gesture.current.y);
  };
  const finish = () => {
    if (gesture.current) gesture.current.active = false;
    if (bounds.current) {
      bounds.current = null;
      gesture.current = null;
    }
    onInteracting(false);
  };
  const pureHue = toHex({ h: hsv.h, s: 1, v: 1 });

  return (
    <View style={styles.picker}>
      <View ref={areaRef} testID="colour-picker-area" accessibilityLabel="Colour saturation and brightness"
        accessibilityHint="Drag to choose a colour, or enter its hex value below."
        onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false} onResponderGrant={(event) => grant('area', event)}
        onResponderMove={(event) => move('area', event)} onResponderRelease={finish} onResponderTerminate={finish}
        style={[styles.area, { backgroundColor: pureHue }]}>
        <LinearGradient pointerEvents="none" colors={['#FFFFFF', 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        <LinearGradient pointerEvents="none" colors={['transparent', '#000000']} style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={[styles.marker, { left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }]} />
      </View>
      <View ref={hueRef} testID="colour-picker-hue" accessibilityRole="adjustable" accessibilityLabel="Background hue"
        accessibilityValue={{ min: 0, max: 359, now: Math.round(hsv.h) % 360 }}
        aria-valuemin={0} aria-valuemax={359} aria-valuenow={Math.round(hsv.h) % 360}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => {
          const next = { ...current.current, h: (current.current.h + (event.nativeEvent.actionName === 'increment' ? 15 : 345)) % 360 };
          current.current = next;
          setHsv(next);
          const hex = toHex(next);
          if (hex !== color) {
            pendingEmitted.current.add(hex);
            onChange(hex);
          }
        }}
        onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false} onResponderGrant={(event) => grant('hue', event)}
        onResponderMove={(event) => move('hue', event)} onResponderRelease={finish} onResponderTerminate={finish}
        style={styles.hue}>
        <LinearGradient pointerEvents="none" colors={['#FF0000', '#FFFF00', '#00FF00', '#00FFFF', '#0000FF', '#FF00FF', '#FF0000']}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={[styles.marker, { left: `${hsv.h / 360 * 100}%`, top: '50%' }]} />
      </View>
      <Text style={styles.hint}>Drag to choose a colour, or enter a hex value.</Text>
    </View>
  );
}

const createStyles = (text: string, background: string) => StyleSheet.create({
  picker: { gap: 12 },
  area: { height: 140, overflow: 'hidden', borderRadius: 8 },
  hue: { height: 36, overflow: 'hidden', borderRadius: 8 },
  marker: { position: 'absolute', width: 18, height: 18, marginLeft: -9, marginTop: -9, borderRadius: 9, borderWidth: 2, borderColor: background, backgroundColor: 'transparent' },
  hint: { color: text, fontSize: 12 },
});
