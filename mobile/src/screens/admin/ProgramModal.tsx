import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { api } from '../../api';
import { getErrorMessage } from '../../api/client';
import { FormModal } from '../../components/FormPage';
import { Banner, Button, Card, Segmented, Stepper } from '../../components/ui';
import { Text } from '../../components/Text';
import { EXERCISES } from '../../constants/exercises';
import { useTheme, useThemedStyles, type Colors } from '../../context/ThemeContext';
import type { ActivityType, Assignment, Overview } from '../../types';

const DIFFICULTIES = [
  { value: 'Easy', label: 'Easy' },
  { value: 'Medium', label: 'Medium' },
  { value: 'Hard', label: 'Hard' },
] as const;

type Row = Assignment & { enabled: boolean };

/** One row per exercise the hand tracker supports; unassigned ones start switched off. */
function initialRows(overview: Overview): Row[] {
  return (Object.keys(EXERCISES) as ActivityType[]).map((activity_type) => {
    const assigned = overview.todays_exercises.find((e) => e.activity_type === activity_type);
    return {
      activity_type,
      enabled: !!assigned,
      difficulty: assigned?.difficulty ?? 'Easy',
      estimated_minutes: assigned?.estimated_minutes ?? 5,
      sets: assigned?.sets ?? 3,
      target_reps: assigned?.target_reps ?? 10,
    };
  });
}

export function ProgramModal({ patientId, overview, onClose, onSaved }: {
  patientId: number; overview: Overview; onClose: () => void; onSaved: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const [weeks, setWeeks] = useState(overview.program_weeks);
  const [rows, setRows] = useState(() => initialRows(overview));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const update = (activity: ActivityType, changes: Partial<Row>) =>
    setRows((all) => all.map((row) => (row.activity_type === activity ? { ...row, ...changes } : row)));

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.saveProgram(patientId, {
        program_weeks: weeks,
        exercises: rows.filter((row) => row.enabled).map(({ enabled: _enabled, ...assignment }) => assignment),
      });
      onSaved();
    } catch (e) {
      setError(getErrorMessage(e));
      setSaving(false);
    }
  };

  return (
    <FormModal title="Exercise program" onClose={onClose}>
      <View style={styles.content}>
        <Card><Stepper label="Program length (weeks)" value={weeks} min={1} max={104} onChange={setWeeks} /></Card>
        {rows.map((row) => {
          const { name } = EXERCISES[row.activity_type];
          return (
            <Card key={row.activity_type} style={styles.card}>
              <View style={styles.row}>
                <Text style={styles.name}>{name}</Text>
                <Switch
                  accessibilityLabel={`Assign ${name}`}
                  value={row.enabled}
                  onValueChange={(enabled) => update(row.activity_type, { enabled })}
                  trackColor={{ true: colors.accent, false: colors.border }}
                />
              </View>
              {row.enabled && (
                <>
                  <Segmented
                    options={DIFFICULTIES} value={row.difficulty}
                    onChange={(difficulty) => update(row.activity_type, { difficulty })}
                  />
                  <Stepper label="Sets per day" value={row.sets} min={1} max={20} onChange={(sets) => update(row.activity_type, { sets })} />
                  <Stepper label="Reps per set" value={row.target_reps} min={1} max={200} onChange={(target_reps) => update(row.activity_type, { target_reps })} />
                  <Stepper label="Minutes" value={row.estimated_minutes} min={1} max={120} onChange={(estimated_minutes) => update(row.activity_type, { estimated_minutes })} />
                </>
              )}
            </Card>
          );
        })}
        {error && <Banner message={error} />}
        <Button title="Save program" loading={saving} onPress={() => void save()} />
      </View>
    </FormModal>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  content: { gap: 14 },
  card: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  name: { color: c.text, fontSize: 16, fontWeight: '700' },
});
