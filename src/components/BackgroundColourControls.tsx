import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { isGroupImageBackground } from '../lib/groupDetails';
import { useTheme } from '../themeContext';
import BackgroundColourPicker from './BackgroundColourPicker';

type Props = {
  value: string;
  onChange: (value: string) => void;
  onInteracting: (interacting: boolean) => void;
  inputLabel: string;
};

export default function BackgroundColourControls({ value, onChange, onInteracting, inputLabel }: Props) {
  const theme = useTheme();
  const styles = useMemo(() => StyleSheet.create({
    content: { gap: 10 },
    choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    choice: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 10, backgroundColor: theme.colors.surface_card, borderWidth: 1, borderColor: theme.colors.border_contrast },
    selected: { borderColor: theme.colors.accent_highlight, backgroundColor: theme.colors.box_active_state },
    text: { color: theme.colors.text_secondary, fontSize: 15 },
    input: { color: theme.colors.text_primary, backgroundColor: theme.colors.surface_card, borderWidth: 1, borderColor: theme.colors.border_contrast, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11 },
    error: { color: theme.colors.text_secondary, fontSize: 13 },
  }), [theme]);
  return (
    <View style={styles.content}>
      <BackgroundColourPicker color={value} onChange={onChange} onInteracting={onInteracting} />
      <View style={styles.choices}>
        {([['None', ''], ['Black', '#000000'], ['White', '#FFFFFF']] as const).map(([label, colour]) => (
          <Pressable key={label} accessibilityRole="radio" accessibilityLabel={`Background ${label}`}
            accessibilityState={{ checked: value.toUpperCase() === colour }} aria-checked={value.toUpperCase() === colour}
            onPress={() => onChange(colour)} style={[styles.choice, value.toUpperCase() === colour && styles.selected]}>
            <Text style={styles.text}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput value={value} onChangeText={onChange} autoCapitalize="characters"
        placeholder="#RRGGBB" placeholderTextColor={theme.colors.text_secondary} style={styles.input}
        accessibilityLabel={inputLabel} />
      {value !== '' && !isGroupImageBackground(value) &&
        <Text accessibilityRole="alert" style={styles.error}>Enter a colour as #RRGGBB or clear it.</Text>}
    </View>
  );
}
