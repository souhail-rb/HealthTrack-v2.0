import { Pencil, Trash2, UserPlus } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, FlatList, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '../../api';
import { getErrorMessage } from '../../api/client';
import { LoadState, ScreenHeader } from '../../components/Screen';
import { Button, Card, IconButton } from '../../components/ui';
import { useTheme, useThemedStyles, type Colors } from '../../context/ThemeContext';
import { useQuery } from '../../hooks/useQuery';
import type { Patient } from '../../types';
import { PatientFormModal } from './PatientFormModal';

function PatientRow({ patient, onEdit, onDelete }: { patient: Patient; onEdit: () => void; onDelete: () => void }) {
  const styles = useThemedStyles(createStyles);
  const profile = [`${patient.age} yrs`, patient.gender, `${Number(patient.height)} cm`, `${Number(patient.weight)} kg`];
  return (
    <Card style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.name}>{patient.name}</Text>
        <Text style={styles.meta}>{profile.filter(Boolean).join(' · ')}</Text>
        <Text style={styles.meta}>{patient.username ? `@${patient.username}` : 'No login account'}</Text>
      </View>
      <IconButton icon={Pencil} label={`Edit ${patient.name}`} tone="accent" onPress={onEdit} />
      <IconButton icon={Trash2} label={`Delete ${patient.name}`} tone="danger" onPress={onDelete} />
    </Card>
  );
}

export function PatientsScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { top } = useSafeAreaInsets();
  const { data, error, refreshing, refresh } = useQuery(api.patients);
  const [search, setSearch] = useState('');
  // undefined = form closed, null = new patient
  const [editing, setEditing] = useState<Patient | null | undefined>(undefined);

  const query = search.trim().toLowerCase();
  const visible = (data ?? []).filter((p) => `${p.name} ${p.username ?? ''}`.toLowerCase().includes(query));

  const remove = async (patient: Patient) => {
    try {
      await api.deletePatient(patient.id);
    } catch (e) {
      Alert.alert('Could not delete patient', getErrorMessage(e));
    }
    await refresh();
  };

  const confirmDelete = (patient: Patient) =>
    Alert.alert(`Delete ${patient.name}?`, 'Their profile and login account are removed permanently.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void remove(patient) },
    ]);

  return (
    <View style={styles.screen}>
      <FlatList
        contentContainerStyle={[styles.content, { paddingTop: top + 12 }]}
        data={visible}
        keyExtractor={(patient) => String(patient.id)}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <PatientRow patient={item} onEdit={() => setEditing(item)} onDelete={() => confirmDelete(item)} />
        )}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <ScreenHeader title="Patients" subtitle={data ? `${data.length} registered` : undefined} />
            <TextInput
              accessibilityLabel="Search patients"
              value={search}
              onChangeText={setSearch}
              placeholder="Search by name or username"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              clearButtonMode="while-editing"
              style={styles.search}
            />
            <Button title="Add patient" icon={UserPlus} onPress={() => setEditing(null)} />
            <LoadState loaded={!!data} error={error} onRetry={refresh} />
          </View>
        }
        ListEmptyComponent={
          data ? <Text style={styles.empty}>{query ? 'No patients match your search.' : 'No patients yet.'}</Text> : undefined
        }
      />
      {editing !== undefined && (
        <PatientFormModal
          key={editing?.id ?? 'new'}
          patient={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            void refresh();
          }}
        />
      )}
    </View>
  );
}

const createStyles = (c: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  content: { paddingHorizontal: 16, paddingBottom: 32, gap: 10 },
  header: { gap: 12, marginBottom: 6 },
  search: {
    minHeight: 46, borderRadius: 10, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface,
    color: c.text, paddingHorizontal: 14, fontSize: 16,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 14 },
  rowText: { flex: 1, gap: 3 },
  name: { color: c.text, fontSize: 16, fontWeight: '700' },
  meta: { color: c.textMuted, fontSize: 13 },
  empty: { color: c.textMuted, fontSize: 15, textAlign: 'center', paddingVertical: 48 },
});
