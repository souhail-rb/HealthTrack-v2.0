import { useNavigation } from '@react-navigation/native';
import { Building2, Hand } from 'lucide-react-native';
import { useState } from 'react';
import {
  Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getErrorMessage } from '../api/client';
import { DEMO_ACCOUNTS } from '../api/mock';
import { Banner, Button, Card, Field, Segmented } from '../components/ui';
import { USE_MOCK_API } from '../config';
import { useAuth } from '../context/AuthContext';
import { useTheme, useThemedStyles, type Colors } from '../context/ThemeContext';
import type { LoginRole } from '../types';

const ROLES = [
  { value: 'patient', label: 'Patient' },
  { value: 'physician', label: 'Physician' },
] as const;

export function LoginScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { signIn } = useAuth();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const [role, setRole] = useState<LoginRole>('patient');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (submitting) return;
    if (!username.trim() || !password) {
      setError('Enter your username and password.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await signIn(username.trim(), password, role); // on success the navigator replaces this screen
    } catch (e) {
      setError(getErrorMessage(e));
      setSubmitting(false);
    }
  };

  const fillDemo = () => {
    setUsername(DEMO_ACCOUNTS[role].username);
    setPassword(DEMO_ACCOUNTS[role].password);
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brand}>
          <View style={styles.logo}><Hand size={26} color={colors.onAccent} /></View>
          <Text style={styles.title}>HealthTrack</Text>
          <Text style={styles.subtitle}>Hand rehabilitation, tracked at home.</Text>
        </View>

        <Card style={styles.form}>
          <Segmented
            options={ROLES}
            value={role}
            onChange={(value) => {
              setRole(value);
              setError(null);
            }}
          />
          {error && <Banner message={error} />}
          <View>
            <Field
              label="Username"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username"
              textContentType="username"
              returnKeyType="next"
            />
            <Field
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={() => void submit()}
            />
            <Pressable
              accessibilityRole="link"
              hitSlop={10}
              style={styles.forgot}
              onPress={() => navigation.navigate('ForgotPassword', { username: username.trim() })}
            >
              <Text style={styles.link}>Forgot password?</Text>
            </Pressable>
          </View>
          <Button
            title={role === 'patient' ? 'Sign in as patient' : 'Sign in as physician'}
            loading={submitting}
            onPress={() => void submit()}
          />
          <Button
            title="Hospital SSO"
            icon={Building2}
            variant="secondary"
            onPress={() => Alert.alert('Hospital SSO', 'Your hospital has not connected single sign-on to HealthTrack. Use your username and password.')}
          />
        </Card>

        {USE_MOCK_API && (
          <View style={styles.demo}>
            <Text style={styles.subtitle}>Demo mode: no server is being used.</Text>
            <Pressable accessibilityRole="button" hitSlop={10} onPress={fillDemo}>
              <Text style={styles.link}>Fill in the demo {role} account</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, gap: 24 },
  brand: { alignItems: 'center', gap: 6 },
  logo: {
    width: 52, height: 52, borderRadius: 15, backgroundColor: c.accent, alignItems: 'center',
    justifyContent: 'center', marginBottom: 8,
  },
  title: { color: c.text, fontSize: 30, fontWeight: '800', letterSpacing: -0.8 },
  subtitle: { color: c.textMuted, fontSize: 14 },
  form: { gap: 16, padding: 20 },
  forgot: { alignSelf: 'flex-end' },
  link: { color: c.accent, fontSize: 14, fontWeight: '600' },
  demo: { alignItems: 'center', gap: 8 },
});
