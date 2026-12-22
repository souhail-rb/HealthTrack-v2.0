import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Check, Flame, Pencil, Percent, Plus, Repeat, Trash2 } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { api } from '../../api';
import { getErrorMessage } from '../../api/client';
import { FormPage } from '../../components/FormPage';
import { KpiGrid } from '../../components/KpiGrid';
import { MetricCards } from '../../components/MetricCards';
import { LoadState } from '../../components/Screen';
import { Banner, Button, Card, Field, IconButton, Pill, SectionTitle } from '../../components/ui';
import { useThemedStyles, type Colors } from '../../context/ThemeContext';
import { useQuery } from '../../hooks/useQuery';
import type { RootStackParamList } from '../../navigation/types';
import type { Measurement } from '../../types';
import { formatShortDate, parseDay } from '../../utils/dates';
import { describePatient } from '../../utils/patients';
import { MeasurementModal } from './MeasurementModal';
import { PatientFormModal } from './PatientFormModal';
import { ProgramModal } from './ProgramModal';

const describeMeasurement = (m: Measurement) =>
  [
    m.grip_strength !== null && `Grip ${Number(m.grip_strength)} kg`,
    m.range_of_motion !== null && `Motion ${m.range_of_motion}°`,
    m.pain_level !== null && `Pain ${m.pain_level}/10`,
  ].filter(Boolean).join(' · ');

export function PatientDetailScreen({ route, navigation }: NativeStackScreenProps<RootStackParamList, 'PatientDetail'>) {
  const { patientId, name } = route.params;
  const styles = useThemedStyles(createStyles);
  const { data, error, refresh } = useQuery(useCallback(() => api.patientSummary(patientId), [patientId]));
  const [modal, setModal] = useState<'profile' | 'program' | 'measurement' | null>(null);
  const [note, setNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const close = () => setModal(null);
  const saved = () => {
    close();
    void refresh();
  };

  /** Runs a change, then reloads; on failure shows why. Returns whether it worked. */
  const change = async (action: () => Promise<void>) => {
    try {
      await action();
    } catch (e) {
      Alert.alert('That did not work', getErrorMessage(e));
      return false;
    }
    await refresh();
    return true;
  };

  const addNote = async () => {
    if (!note.trim()) return;
    setSavingNote(true);
    if (await change(() => api.addNote(patientId, note.trim()))) setNote('');
    setSavingNote(false);
  };

  const confirm = (title: string, message: string, onConfirm: () => void) =>
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: onConfirm },
    ]);

  const deletePatient = async () => {
    try {
      await api.deletePatient(patientId);
      navigation.goBack();
    } catch (e) {
      Alert.alert('Could not delete patient', getErrorMessage(e));
    }
  };

  return (
    <FormPage title={data?.patient.name ?? name} onClose={() => navigation.goBack()}>
      <View style={styles.content}>
        <LoadState loaded={!!data} error={error} onRetry={() => void refresh()} />
        {data && (
          <>
            {data.patient.reset_requested && (
              <Banner tone="gold" message="Forgot their password. Edit the profile to set a new one." />
            )}
            <Card style={styles.row}>
              <View style={styles.text}>
                <Text style={styles.strong}>{describePatient(data.patient)}</Text>
                <Text style={styles.meta}>{data.patient.username ? `@${data.patient.username}` : 'No login account'}</Text>
                <Text style={styles.meta}>Week {data.overview.recovery_week} of {data.overview.program_weeks}</Text>
              </View>
              <IconButton icon={Pencil} label="Edit profile" tone="accent" onPress={() => setModal('profile')} />
            </Card>

            <KpiGrid
              items={[
                { label: 'Sessions Done', value: String(data.overview.kpis.sessions_done), caption: 'completed sets', icon: Check, tone: 'accent' },
                { label: 'Current Streak', value: String(data.overview.kpis.current_streak), caption: 'days in a row', icon: Flame, tone: 'gold' },
                { label: 'Avg. Completion', value: String(data.overview.kpis.avg_completion), unit: '%', caption: 'of target reps', icon: Percent, tone: 'indigo' },
                { label: 'Total Reps', value: data.overview.kpis.total_reps.toLocaleString(), caption: 'all time', icon: Repeat, tone: 'warn' },
              ]}
            />

            <Card>
              <SectionTitle action={<IconButton icon={Pencil} label="Edit program" tone="accent" onPress={() => setModal('program')} />}>
                Exercise program
              </SectionTitle>
              {data.overview.todays_exercises.length === 0 && <Text style={styles.meta}>No exercises assigned.</Text>}
              {data.overview.todays_exercises.map((e) => (
                <View key={e.activity_type} style={styles.item}>
                  <View style={styles.text}>
                    <Text style={styles.strong}>{e.name}</Text>
                    <Text style={styles.meta}>
                      {e.sets} × {e.target_reps} reps · {e.estimated_minutes} min · {e.completed_sets}/{e.sets} today
                    </Text>
                  </View>
                  <Pill label={e.difficulty} tone="muted" />
                </View>
              ))}
            </Card>

            <Card>
              <SectionTitle>Notes to the patient</SectionTitle>
              <Field
                label="New note" value={note} onChangeText={setNote} multiline maxLength={2000} style={styles.noteInput}
              />
              <Button title="Add note" icon={Plus} loading={savingNote} disabled={!note.trim()} style={styles.addNote} onPress={() => void addNote()} />
              {data.notes.map((n) => (
                <View key={n.id} style={styles.item}>
                  <View style={styles.text}>
                    <Text style={styles.body}>{n.text}</Text>
                    <Text style={styles.meta}>{n.author} · {formatShortDate(parseDay(n.date))}</Text>
                  </View>
                  <IconButton
                    icon={Trash2} label="Delete note" tone="danger"
                    onPress={() => confirm('Delete this note?', 'The patient will no longer see it.', () =>
                      void change(() => api.deleteNote(n.id)))}
                  />
                </View>
              ))}
            </Card>

            <View>
              <SectionTitle action={<IconButton icon={Plus} label="Add measurement" tone="accent" onPress={() => setModal('measurement')} />}>
                Measurements
              </SectionTitle>
              <MetricCards metrics={data.overview.metrics} />
              {data.measurements.length > 0 && (
                <Card style={styles.log}>
                  {data.measurements.map((m) => (
                    <View key={m.id} style={styles.item}>
                      <View style={styles.text}>
                        <Text style={styles.body}>{describeMeasurement(m)}</Text>
                        <Text style={styles.meta}>{formatShortDate(new Date(m.recorded_at))}</Text>
                      </View>
                      <IconButton
                        icon={Trash2} label="Delete measurement" tone="danger"
                        onPress={() => confirm('Delete this measurement?', describeMeasurement(m), () =>
                          void change(() => api.deleteMeasurement(m.id)))}
                      />
                    </View>
                  ))}
                </Card>
              )}
            </View>

            <Card>
              <SectionTitle>Recent sessions</SectionTitle>
              {data.sessions.length === 0 && <Text style={styles.meta}>No sessions yet.</Text>}
              {data.sessions.map((s) => (
                <View key={s.id} style={styles.item}>
                  <View style={styles.text}>
                    <Text style={styles.body}>{s.activity_name}</Text>
                    <Text style={styles.meta}>
                      {formatShortDate(new Date(s.start_time))} · {s.reps_count}/{s.target_reps} reps · {s.duration_minutes} min
                    </Text>
                  </View>
                  <Pill label={s.is_completed ? 'Completed' : 'Partial'} tone={s.is_completed ? 'accent' : 'gold'} />
                </View>
              ))}
            </Card>

            <Button
              title="Delete patient" icon={Trash2} variant="danger"
              onPress={() => confirm(
                `Delete ${data.patient.name}?`,
                'Their profile, login account, notes and measurements are removed permanently.',
                () => void deletePatient(),
              )}
            />

            {modal === 'profile' && <PatientFormModal patient={data.patient} onClose={close} onSaved={saved} />}
            {modal === 'program' && (
              <ProgramModal patientId={patientId} overview={data.overview} onClose={close} onSaved={saved} />
            )}
            {modal === 'measurement' && <MeasurementModal patientId={patientId} onClose={close} onSaved={saved} />}
          </>
        )}
      </View>
    </FormPage>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  content: { gap: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1, gap: 3 },
  strong: { color: c.text, fontSize: 15, fontWeight: '700' },
  body: { color: c.text, fontSize: 14, lineHeight: 20 },
  meta: { color: c.textMuted, fontSize: 13 },
  item: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border,
  },
  noteInput: { minHeight: 84, paddingTop: 12, textAlignVertical: 'top' },
  addNote: { marginBottom: 10 },
  log: { marginTop: 12, paddingVertical: 4 },
});
