import type { NavigatorScreenParams } from '@react-navigation/native';

import type { ProgramExercise } from '../types';

export type PatientTabsParamList = {
  Overview: undefined;
  Exercises: undefined;
  Progress: undefined;
  History: undefined;
  Badges: undefined;
};

export type AdminTabsParamList = {
  AdminOverview: undefined;
  Patients: undefined;
};

export type RootStackParamList = {
  Login: undefined;
  ForgotPassword: { username: string };
  Account: undefined;
  PatientTabs: NavigatorScreenParams<PatientTabsParamList> | undefined;
  Tracking: { exercise: ProgramExercise };
  PatientDetail: { patientId: number; name: string };
  AdminTabs: NavigatorScreenParams<AdminTabsParamList> | undefined;
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
