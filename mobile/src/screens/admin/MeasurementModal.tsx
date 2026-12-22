import { useState } from 'react';

import { api } from '../../api';
import { getErrorMessage } from '../../api/client';
import { FormModal } from '../../components/FormPage';
import { Banner, Button, Field } from '../../components/ui';
import type { MeasurementInput } from '../../types';

export function MeasurementModal({ patientId, onClose, onSaved }: {
  patientId: number; onClose: () => void; onSaved: () => void;
}) {
  const [grip, setGrip] = useState('');
  const [motion, setMotion] = useState('');
  const [pain, setPain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const read = (): MeasurementInput | string => {
    const input: MeasurementInput = {};
    const kg = grip.trim().replace(',', '.');
    if (kg) {
      if (!/^\d{1,3}(\.\d)?$/.test(kg)) return 'Grip strength must be a number like 24 or 24.5.';
      input.grip_strength = kg;
    }
    if (motion.trim()) {
      if (!/^\d{1,3}$/.test(motion.trim()) || Number(motion) > 360) return 'Range of motion must be 0 to 360 degrees.';
      input.range_of_motion = Number(motion);
    }
    if (pain.trim()) {
      if (!/^\d{1,2}$/.test(pain.trim()) || Number(pain) > 10) return 'Pain level must be 0 to 10.';
      input.pain_level = Number(pain);
    }
    return Object.keys(input).length ? input : 'Enter at least one measurement.';
  };

  const save = async () => {
    const input = read();
    if (typeof input === 'string') return setError(input);
    setSaving(true);
    setError(null);
    try {
      await api.addMeasurement(patientId, input);
      onSaved();
    } catch (e) {
      setError(getErrorMessage(e));
      setSaving(false);
    }
  };

  return (
    <FormModal title="New measurement" onClose={onClose}>
      <Field label="Grip strength (kg)" value={grip} onChangeText={setGrip} keyboardType="decimal-pad" />
      <Field label="Range of motion (degrees)" value={motion} onChangeText={setMotion} keyboardType="number-pad" />
      <Field label="Pain level (0 to 10)" value={pain} onChangeText={setPain} keyboardType="number-pad" />
      {error && <Banner message={error} />}
      <Button title="Save measurement" loading={saving} onPress={() => void save()} style={{ marginTop: 12 }} />
    </FormModal>
  );
}
