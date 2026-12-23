import { useNavigation } from '@react-navigation/native';
import { Moon, Sun, UserRound } from 'lucide-react-native';
import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme, useThemedStyles, type Colors } from '../context/ThemeContext';
import { Banner, Button, IconButton } from './ui';
import { Appear, Placeholder } from './motion';
import { Text } from './Text';

export function ScreenHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  const styles = useThemedStyles(createStyles);
  const { mode, toggleTheme } = useTheme();
  const navigation = useNavigation();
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
      <IconButton icon={UserRound} label="Account" onPress={() => navigation.navigate('Account')} />
    </View>
  );
}

/** What to show in place of content that has not loaded, or null once it has. */
export function LoadState({ loaded, error, onRetry }: { loaded: boolean; error: string | null; onRetry: () => void }) {
  const styles = useThemedStyles(createStyles);
  if (loaded) return error ? <Banner message={error} /> : null;
  if (!error) {
    return (
      <View accessible accessibilityLabel="Loading" style={styles.placeholders}>
        <Placeholder height={150} />
        <Placeholder height={96} />
        <Placeholder height={96} />
      </View>
    );
  }
  return (
    <View style={styles.state}>
      <Text style={styles.stateText}>{error}</Text>
      <Button title="Try again" variant="secondary" onPress={onRetry} />
    </View>
  );
}

/** Direct children, looking inside fragments. */
function sections(children: ReactNode): ReactNode[] {
  return Children.toArray(children).flatMap((child) =>
    isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment ? sections(child.props.children) : [child]);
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
      {sections(children).map((section, i) => <Appear key={i} index={i}>{section}</Appear>)}
    </ScrollView>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  content: { paddingHorizontal: 16, paddingBottom: 32, gap: 20 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerText: { flex: 1 },
  title: { color: c.text, fontSize: 27, fontWeight: '800', letterSpacing: -0.6 },
  subtitle: { color: c.textMuted, fontSize: 14, marginTop: 2, lineHeight: 20 },
  placeholders: { gap: 14 },
  state: { paddingVertical: 64, alignItems: 'center', gap: 16 },
  stateText: { color: c.textMuted, fontSize: 15, textAlign: 'center', lineHeight: 22 },
});
