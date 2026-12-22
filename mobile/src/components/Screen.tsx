import { LogOut, Moon, Sun } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ActivityIndicator, Alert, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '../context/AuthContext';
import { useTheme, useThemedStyles, type Colors } from '../context/ThemeContext';
import { Banner, Button, IconButton } from './ui';

export function ScreenHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  const styles = useThemedStyles(createStyles);
  const { mode, toggleTheme } = useTheme();
  const { signOut } = useAuth();
  const confirmSignOut = () =>
    Alert.alert('Sign out?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);
  return (
    <View style={styles.header}>
      <View style={styles.headerText}>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      </View>
      <IconButton
        icon={mode === 'dark' ? Sun : Moon}
        label={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        onPress={toggleTheme}
      />
      <IconButton icon={LogOut} label="Sign out" onPress={confirmSignOut} />
    </View>
  );
}

/** What to show in place of content that has not loaded, or null once it has. */
export function LoadState({ loaded, error, onRetry }: { loaded: boolean; error: string | null; onRetry: () => void }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  if (loaded) return error ? <Banner message={error} /> : null;
  return (
    <View style={styles.state}>
      {error ? (
        <>
          <Text style={styles.stateText}>{error}</Text>
          <Button title="Try again" variant="secondary" onPress={onRetry} />
        </>
      ) : (
        <ActivityIndicator accessibilityLabel="Loading" size="large" color={colors.accent} />
      )}
    </View>
  );
}

interface ScreenProps {
  title: string;
  subtitle?: string;
  loaded: boolean;
  error: string | null;
  refreshing: boolean;
  onRefresh: () => void;
  children?: ReactNode;
}

/** Scrolling tab screen: header, pull to refresh, and loading / error states. */
export function Screen({ title, subtitle, loaded, error, refreshing, onRefresh, children }: ScreenProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { top } = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: top + 12 }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
    >
      <ScreenHeader title={title} subtitle={subtitle} />
      <LoadState loaded={loaded} error={error} onRetry={onRefresh} />
      {children}
    </ScrollView>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  content: { paddingHorizontal: 16, paddingBottom: 32, gap: 20 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerText: { flex: 1 },
  title: { color: c.text, fontSize: 25, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { color: c.textMuted, fontSize: 14, marginTop: 2, lineHeight: 20 },
  state: { paddingVertical: 64, alignItems: 'center', gap: 16 },
  stateText: { color: c.textMuted, fontSize: 15, textAlign: 'center', lineHeight: 22 },
});
