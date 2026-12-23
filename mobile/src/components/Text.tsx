import { StyleSheet, Text as NativeText, type TextProps, type TextStyle } from 'react-native';

/** Epilogue for reading, Syne for headings and big numbers: the web app's typefaces. */
export const fonts = {
  regular: 'Epilogue_400Regular',
  medium: 'Epilogue_500Medium',
  semibold: 'Epilogue_600SemiBold',
  bold: 'Epilogue_700Bold',
  display: 'Syne_700Bold',
} as const;

const BY_WEIGHT: Partial<Record<string, string>> = {
  '500': fonts.medium,
  '600': fonts.semibold,
  '700': fonts.bold,
  '800': fonts.display,
};

/**
 * Turns `fontWeight` into the matching font file. Custom fonts have one file per
 * weight, and Android would otherwise fake the bold.
 */
export function withFont(style: TextStyle): TextStyle {
  const { fontWeight, ...rest } = style;
  return { fontFamily: BY_WEIGHT[String(fontWeight)] ?? fonts.regular, ...rest };
}

export function Text({ style, ...props }: TextProps) {
  return <NativeText {...props} style={withFont(StyleSheet.flatten(style) ?? {})} />;
}
