import { createBottomTabNavigator, type BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';
import { DarkTheme, DefaultTheme, NavigationContainer, type Theme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  Activity, Award, Clock, Hand, LayoutGrid, Users, type LucideIcon,
} from 'lucide-react-native';
import { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { AccountScreen } from '../screens/AccountScreen';
import { AdminOverviewScreen } from '../screens/admin/AdminOverviewScreen';
import { PatientDetailScreen } from '../screens/admin/PatientDetailScreen';
import { PatientsScreen } from '../screens/admin/PatientsScreen';
import { ForgotPasswordScreen } from '../screens/ForgotPasswordScreen';
import { LoginScreen } from '../screens/LoginScreen';
import { BadgesScreen } from '../screens/patient/BadgesScreen';
import { ExercisesScreen } from '../screens/patient/ExercisesScreen';
import { HistoryScreen } from '../screens/patient/HistoryScreen';
import { OverviewScreen } from '../screens/patient/OverviewScreen';
import { ProgressScreen } from '../screens/patient/ProgressScreen';
import { TrackingScreen } from '../screens/patient/TrackingScreen';
import { TabBar } from './TabBar';
import type { AdminTabsParamList, PatientTabsParamList, RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();
const PatientTab = createBottomTabNavigator<PatientTabsParamList>();
const AdminTab = createBottomTabNavigator<AdminTabsParamList>();

const tab = (title: string, Icon: LucideIcon): BottomTabNavigationOptions => ({
  title,
  tabBarIcon: ({ color, size }) => <Icon color={color} size={size - 2} />,
});

function PatientTabs() {
  return (
    <PatientTab.Navigator tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, animation: 'shift' }}>
      <PatientTab.Screen name="Overview" component={OverviewScreen} options={tab('Overview', LayoutGrid)} />
      <PatientTab.Screen name="Exercises" component={ExercisesScreen} options={tab('Exercises', Hand)} />
      <PatientTab.Screen name="Progress" component={ProgressScreen} options={tab('Progress', Activity)} />
      <PatientTab.Screen name="History" component={HistoryScreen} options={tab('History', Clock)} />
      <PatientTab.Screen name="Badges" component={BadgesScreen} options={tab('Badges', Award)} />
    </PatientTab.Navigator>
  );
}

function AdminTabs() {
  return (
    <AdminTab.Navigator tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, animation: 'shift' }}>
      <AdminTab.Screen name="AdminOverview" component={AdminOverviewScreen} options={tab('Overview', LayoutGrid)} />
      <AdminTab.Screen name="Patients" component={PatientsScreen} options={tab('Patients', Users)} />
    </AdminTab.Navigator>
  );
}

export function RootNavigator() {
  const { user, loading } = useAuth();
  const { mode, colors } = useTheme();

  const theme = useMemo<Theme>(() => {
    const base = mode === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        primary: colors.accent,
        background: colors.background,
        card: colors.surface,
        text: colors.text,
        border: colors.border,
        notification: colors.danger,
      },
    };
  }, [mode, colors]);

  if (loading) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  return (
    <NavigationContainer theme={theme}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!user ? (
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
          </>
        ) : user.is_staff ? (
          <>
            <Stack.Screen name="AdminTabs" component={AdminTabs} />
            <Stack.Screen name="PatientDetail" component={PatientDetailScreen} />
          </>
        ) : (
          <>
            <Stack.Screen name="PatientTabs" component={PatientTabs} />
            <Stack.Screen name="Tracking" component={TrackingScreen} options={{ presentation: 'fullScreenModal', animation: 'fade_from_bottom' }} />
          </>
        )}
        {user && <Stack.Screen name="Account" component={AccountScreen} options={{ animation: 'fade_from_bottom' }} />}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
