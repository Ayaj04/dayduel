import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
export type Reminder = { enabled: boolean; hour: number; minute: number };
export type ReminderSettings = { morning: Reminder; evening: Reminder };
export const defaultReminders: ReminderSettings = {
  morning: { enabled: true, hour: 6, minute: 30 },
  evening: { enabled: true, hour: 21, minute: 30 },
};
const storageKey = 'dayduel-reminders';
export async function loadReminders(): Promise<ReminderSettings> {
  const raw = await AsyncStorage.getItem(storageKey);
  if (!raw) return defaultReminders;
  try {
    const parsed = JSON.parse(raw) as ReminderSettings;
    return parsed.morning && parsed.evening ? parsed : defaultReminders;
  } catch {
    return defaultReminders;
  }
}
export async function requestNotifications(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const Notifications = await import('expo-notifications');
  await Notifications.setNotificationChannelAsync('reminders', {
    name: 'Daily reminders',
    importance: Notifications.AndroidImportance.HIGH,
  });
  return (await Notifications.requestPermissionsAsync()).granted;
}
let rescheduling: Promise<boolean> = Promise.resolve(false);
export function scheduleReminders(settings: ReminderSettings): Promise<boolean> {
  rescheduling = rescheduling
    .catch(() => false)
    .then(async () => {
      if (Platform.OS === 'web') return false;
      const Notifications = await import('expo-notifications');
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
      await Notifications.cancelAllScheduledNotificationsAsync();
      if (!(await Notifications.getPermissionsAsync()).granted) return false;
      await Notifications.setNotificationChannelAsync('reminders', {
        name: 'Daily reminders',
        importance: Notifications.AndroidImportance.HIGH,
      });
      const messages = {
        morning: {
          title: 'Rise and grind',
          body: 'Aaj ka din jeetna hai. Study block shuru kar!',
        },
        evening: { title: 'Day check', body: 'Goals log kar de, warna dare milega' },
      };
      for (const slot of ['morning', 'evening'] as const) {
        const reminder = settings[slot];
        if (reminder.enabled)
          await Notifications.scheduleNotificationAsync({
            content: messages[slot],
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DAILY,
              hour: reminder.hour,
              minute: reminder.minute,
              channelId: 'reminders',
            },
          });
      }
      return true;
    });
  return rescheduling;
}
export async function saveReminders(settings: ReminderSettings) {
  await AsyncStorage.setItem(storageKey, JSON.stringify(settings));
  return scheduleReminders(settings);
}
export async function cancelReminders() {
  // Cancel after in-flight scheduling so sign-out cannot leave reminders behind.
  rescheduling = rescheduling
    .catch(() => false)
    .then(async () => {
      if (Platform.OS !== 'web')
        await (await import('expo-notifications')).cancelAllScheduledNotificationsAsync();
      return false;
    });
  await rescheduling;
}
