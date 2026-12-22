import { useNavigation } from '@react-navigation/native';
import { ChevronRight, UserPlus } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '../../api';
import { LoadState, ScreenHeader } from '../../components/Screen';
import { Button, Card, Pill } from '../../components/ui';
import { useTheme, useThemedStyles, type Colors } from '../../context/ThemeContext';
import { useQuery } from '../../hooks/useQuery';
import type { Patient } from '../../types';
import { describePatient } from '../../utils/patients';
import { PatientFormModal } from './PatientFormModal';

function PatientRow({ patient, onPress }: { patient: Patient; onPress: () => void }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${patient.name}`} onPress={onPress}>
      <Card style={styles.row}>
        <View style={styles.rowText}>
          <Text style={styles.name}>{patient.name}</Text>
          <Text style={styles.meta}>{describePatient(patient)}</Text>
          <Text style={styles.meta}>{patient.username ? `@${patient.username}` : 'No login account'}</Text>
          {patient.reset_requested && <Pill label="Needs a new password" tone="gold" />}
        </View>
        <ChevronRight size={20} color={colors.textMuted} />
      </Card>
    </Pressable>
  );
}

export function PatientsScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { top } = useSafeAreaInsets();
  const { data, error, refreshing, refresh } = useQuery(api.patients);
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const navigation = useNavigation();

  const query = search.trim().toLowerCase();
  const visible = (data ?? []).filter((p) => `${p.name} ${p.username ?? ''}`.toLowerCase().includes(query));

  return (
    <View style={styles.screen}>
      <FlatList
        contentContainerStyle={[styles.content, { paddingTop: top + 12 }]}
        data={visible}
        keyExtractor={(patient) => String(patient.id)}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <PatientRow
            patient={item}
            onPress={() => navigation.navigate('PatientDetail', { patientId: item.id, name: item.name })}
          />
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
            <Button title="Add patient" icon={UserPlus} onPress={() => setAdding(true)} />
            <LoadState loaded={!!data} error={error} onRetry={refresh} />
          </View>
        }
        ListEmptyComponent={
          data ? <Text style={styles.empty}>{query ? 'No patients match your search.' : 'No patients yet.'}</Text> : undefined
        }
      />
      {adding && (
        <PatientFormModal
          patient={null}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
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
