// Text and TextInput in the app's typeface. Use these instead of the react-native ones.
// They turn fontWeight into the matching bundled font file; `narrow` switches to Archivo Narrow
// (class names, period badges and other signage-style labels).
import type { ComponentProps } from 'react';
import { Text as RNText, TextInput as RNTextInput, StyleSheet, type TextInputProps, type TextProps } from 'react-native';
import { fontFor } from '@/theme/fonts';

function typeface(style: TextProps['style'], narrow?: boolean) {
  const flat = StyleSheet.flatten(style) ?? {};
  if (flat.fontFamily) return style; // an explicit family wins (e.g. monospace)
  return [style, { fontFamily: fontFor(flat.fontWeight, narrow), fontWeight: 'normal' as const }];
}

// React 19: ref is a plain prop and passes straight through.
export function Text({ style, narrow, ...props }: ComponentProps<typeof RNText> & { narrow?: boolean }) {
  return <RNText {...props} style={typeface(style, narrow)} />;
}

export function TextInput({ style, ...props }: ComponentProps<typeof RNTextInput>) {
  return <RNTextInput {...props} style={typeface(style)} />;
}

/** Types for code that refers to them, so callers need only one import. */
export type { TextInputProps, TextProps };
