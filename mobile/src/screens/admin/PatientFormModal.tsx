import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { api } from '../../api';
import { getErrorMessage } from '../../api/client';
import { FormModal } from '../../components/FormPage';
import { Banner, Button, Field, Segmented } from '../../components/ui';
import { Text } from '../../components/Text';
import { useThemedStyles, type Colors } from '../../context/ThemeContext';
import type { Patient, PatientInput } from '../../types';

const GENDERS = [
  { value: 'Female', label: 'Female' },
  { value: 'Male', label: 'Male' },
  { value: 'Other', label: 'Other' },
] as const;

type Errors = Partial<Record<'name' | 'age' | 'height' | 'weight' | 'username' | 'password', string>>;

/** Mount it to open it; give it a `key` per patient so the fields start fresh. */
export function PatientFormModal({ patient, onClose, onSaved }: {
  patient: Patient | null; onClose: () => void; onSaved: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const [name, setName] = useState(patient?.name ?? '');
  const [age, setAge] = useState(patient ? String(patient.age) : '');
  const [gender, setGender] = useState(patient?.gender ?? '');
  const [height, setHeight] = useState(patient?.height ?? '');
  const [weight, setWeight] = useState(patient?.weight ?? '');
  const [username, setUsername] = useState(patient?.username ?? '');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const hasAccount = !!patient?.username;

  const validate = (): PatientInput | null => {
    const input: PatientInput = {
      name: name.trim(),
      age: Number(age),
      gender,
      height: height.trim().replace(',', '.'), // decimal comma keyboards
      weight: weight.trim().replace(',', '.'),
    };
    const isMeasure = (value: string) => /^\d{1,3}(\.\d{1,2})?$/.test(value) && Number(value) > 0;
    const found: Errors = {};
    if (!input.name) found.name = 'Enter a name.';
    if (!/^\d{1,3}$/.test(age.trim()) || input.age > 130) found.age = 'Enter an age from 0 to 130.';
    if (!isMeasure(input.height)) found.height = 'E.g. 175 or 175.5';
    if (!isMeasure(input.weight)) found.weight = 'E.g. 70 or 70.5';

    const newUsername = username.trim();
    // Existing patients without a login may stay that way; new ones need credentials.
    const needsAccount = !patient || (!hasAccount && !!(newUsername || password));
    if (!newUsername && (needsAccount || hasAccount)) found.username = 'Enter a username.';
    if (!password && needsAccount) found.password = 'Enter a password.';
    if (newUsername && newUsername !== patient?.username) input.username = newUsername;
    if (password) input.password = password;

    setErrors(found);
    return Object.keys(found).length ? null : input;
  };

  const save = async () => {
    const input = validate();
    if (!input) return;
    setSaving(true);
    setSubmitError(null);
    try {
      await (patient ? api.updatePatient(patient.id, input) : api.createPatient(input));
      onSaved();
    } catch (e) {
      setSubmitError(getErrorMessage(e));
      setSaving(false);
    }
  };

  return (
    <FormModal title={patient ? 'Edit patient' : 'New patient'} onClose={onClose}>
      <Field label="Full name" value={name} onChangeText={setName} error={errors.name} maxLength={100} />
      <Field label="Age" value={age} onChangeText={setAge} error={errors.age} keyboardType="number-pad" maxLength={3} />
      <Text style={styles.label}>Gender</Text>
      <View style={styles.gender}>
        <Segmented
          options={GENDERS}
          value={GENDERS.find((g) => g.value === gender)?.value ?? null}
          onChange={setGender}
        />
      </View>
      <View style={styles.row}>
        <View style={styles.half}>
          <Field label="Height (cm)" value={height} onChangeText={setHeight} error={errors.height} keyboardType="decimal-pad" />
        </View>
        <View style={styles.half}>
          <Field label="Weight (kg)" value={weight} onChangeText={setWeight} error={errors.weight} keyboardType="decimal-pad" />
        </View>
      </View>
      <Field
        label="Username" value={username} onChangeText={setUsername} error={errors.username}
        autoCapitalize="none" autoCorrect={false} autoComplete="off" maxLength={150}
      />
      <Field
        label={hasAccount ? 'New password (leave blank to keep)' : 'Password'}
        value={password} onChangeText={setPassword} error={errors.password}
        secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword"
      />
      {patient?.reset_requested && (
        <Banner
          tone="gold"
          message="This patient forgot their password. Confirm it is really them, then set a new one above."
        />
      )}
      {submitError && <Banner message={submitError} />}
      <Button
        title={patient ? 'Save changes' : 'Create patient'} loading={saving} style={styles.save}
        onPress={() => void save()}
      />
    </FormModal>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  label: { color: c.textMuted, fontSize: 13, fontWeight: '600', marginBottom: 6 },
  gender: { marginBottom: 14 },
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  save: { marginTop: 8 },
});
