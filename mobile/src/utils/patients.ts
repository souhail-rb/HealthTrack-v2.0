import type { Patient } from '../types';

export const describePatient = (p: Patient) =>
  [`${p.age} yrs`, p.gender, `${Number(p.height)} cm`, `${Number(p.weight)} kg`].filter(Boolean).join(' · ');
