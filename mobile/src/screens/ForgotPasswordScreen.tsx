import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { api } from '../api';
import { getErrorMessage } from '../api/client';
import { FormPage } from '../components/FormPage';
import { Banner, Button, Field } from '../components/ui';
import { Text } from '../components/Text';
import { useThemedStyles, type Colors } from '../context/ThemeContext';
import type { RootStackParamList } from '../navigation/types';

export function ForgotPasswordScreen({ route, navigation }: NativeStackScreenProps<RootStackParamList, 'ForgotPassword'>) {
  const styles = useThemedStyles(createStyles);
  const [username, setUsername] = useState(route.params.username);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const send = async () => {
    if (sending) return;
    if (!username.trim()) {
      setError('Enter your username.');
      return;
    }
    setError(null);
    setSending(true);
    try {
      await api.forgotPassword(username.trim());
      setSent(true);
    } catch (e) {
      setError(getErrorMessage(e));
    }
    setSending(false);
  };

  return (
    <FormPage title="Forgot password" onClose={() => navigation.goBack()}>
      <View style={styles.content}>
        {sent ? (
          <>
            <Banner
              tone="accent"
              message="If this account exists, your physician has been asked to set a new password. They will give it to you directly."
            />
            <Button title="Back to sign in" onPress={() => navigation.goBack()} />
          </>
        ) : (
          <>
            <Text style={styles.text}>
              Enter your username and we will ask your physician to set a new password for you.
              Physicians: contact your HealthTrack administrator instead.
            </Text>
            <Field
              label="Username" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false}
              onSubmitEditing={() => void send()}
            />
            {error && <Banner message={error} />}
            <Button title="Ask for a new password" loading={sending} onPress={() => void send()} />
          </>
        )}
      </View>
    </FormPage>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  content: { gap: 16 },
  text: { color: c.textMuted, fontSize: 15, lineHeight: 22 },
});
