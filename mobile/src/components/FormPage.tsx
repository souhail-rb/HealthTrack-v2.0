import { X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useThemedStyles, type Colors } from '../context/ThemeContext';
import { IconButton } from './ui';
import { Text } from './Text';

/** Full-screen form with a title and close button, kept clear of the keyboard. */
export function FormPage({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>{title}</Text>
        <IconButton icon={X} label="Close" onPress={onClose} />
      </View>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** FormPage in a modal. Mount it to open it. */
export function FormModal(props: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal animationType="slide" onRequestClose={props.onClose}>
      <FormPage {...props} />
    </Modal>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16,
    paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: c.border,
  },
  title: { flex: 1, color: c.text, fontSize: 20, fontWeight: '800' },
  content: { padding: 16 },
});
