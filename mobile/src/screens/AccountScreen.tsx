import { useNavigation } from '@react-navigation/native';
import { LogOut } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { getErrorMessage } from '../api/client';
import { FormPage } from '../components/FormPage';
import { Banner, Button, Card, Field, SectionTitle, Segmented } from '../components/ui';
import { Text } from '../components/Text';
import { API_URL, USE_MOCK_API } from '../config';
import { useAuth } from '../context/AuthContext';
import { useTheme, useThemedStyles, type Colors } from '../context/ThemeContext';

const THEMES = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
] as const;

function ChangePassword() {
  const styles = useThemedStyles(createStyles);
  const { changePassword } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!current || !next) return setMessage({ text: 'Fill in your current and new password.', ok: false });
    if (next !== repeat) return setMessage({ text: 'The new passwords do not match.', ok: false });
    setSaving(true);
    setMessage(null);
    try {
      await changePassword(current, next);
      setCurrent('');
      setNext('');
      setRepeat('');
      setMessage({ text: 'Password changed. Other devices have been signed out.', ok: true });
    } catch (e) {
      setMessage({ text: getErrorMessage(e), ok: false });
    }
    setSaving(false);
  };

  const field = { secureTextEntry: true, autoCapitalize: 'none' } as const;
  return (
    <Card>
      <SectionTitle>Change password</SectionTitle>
      <Field label="Current password" value={current} onChangeText={setCurrent} autoComplete="current-password" {...field} />
      <Field label="New password" value={next} onChangeText={setNext} autoComplete="new-password" {...field} />
      <Field label="Repeat new password" value={repeat} onChangeText={setRepeat} autoComplete="new-password" {...field} />
      <View style={styles.actions}>
        {message && <Banner message={message.text} tone={message.ok ? 'accent' : 'danger'} />}
        <Button title="Change password" loading={saving} onPress={() => void save()} />
      </View>
    </Card>
  );
}

export function AccountScreen() {
  const styles = useThemedStyles(createStyles);
  const navigation = useNavigation();
  const { mode, toggleTheme } = useTheme();
  const { user, signOut } = useAuth();
  if (!user) return null;

  const confirmSignOut = () =>
    Alert.alert('Sign out?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);

  return (
    <FormPage title="Account" onClose={() => navigation.goBack()}>
      <View style={styles.content}>
        <Card>
          <Text style={styles.name}>{user.name}</Text>
          <Text style={styles.meta}>@{user.username} · {user.is_staff ? 'Physician' : 'Patient'}</Text>
        </Card>
        <Card>
          <SectionTitle>Appearance</SectionTitle>
          <Segmented options={THEMES} value={mode} onChange={(value) => value !== mode && toggleTheme()} />
        </Card>
        <ChangePassword />
        <Button title="Sign out" icon={LogOut} variant="danger" onPress={confirmSignOut} />
        <Text style={styles.server}>{USE_MOCK_API ? 'Demo data, no server' : `Connected to ${API_URL}`}</Text>
      </View>
    </FormPage>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  content: { gap: 16 },
  name: { color: c.text, fontSize: 20, fontWeight: '800' },
  meta: { color: c.textMuted, fontSize: 14, marginTop: 4 },
  actions: { gap: 12 },
  server: { color: c.textMuted, fontSize: 12, textAlign: 'center' },
});
