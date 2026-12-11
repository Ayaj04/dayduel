import { useEffect, useState } from 'react';
import { Platform, Switch, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import {
  defaultReminders,
  loadReminders,
  requestNotifications,
  saveReminders,
  type ReminderSettings as Settings,
} from '../lib/notifications';
import { useAction } from '../hooks/useAction';
import { Button } from './Button';
import { Card, T, layout } from './ui';
import { colors } from '../theme/tokens';
export function ReminderSettings() {
  const [settings, setSettings] = useState<Settings>(defaultReminders),
    [picker, setPicker] = useState<'morning' | 'evening' | null>(null),
    [loaded, setLoaded] = useState(false),
    action = useAction();
  useEffect(() => {
    void action.run(async () => {
      setSettings(await loadReminders());
      setLoaded(true);
    });
  }, []);
  const update = (next: Settings) =>
    action.run(async () => {
      const scheduled = await saveReminders(next);
      setSettings(next);
      if (!scheduled && (next.morning.enabled || next.evening.enabled))
        throw new Error('Settings saved. Allow notifications to activate reminders.');
    });
  const pickerDate = new Date();
  if (picker) {
    pickerDate.setHours(settings[picker].hour, settings[picker].minute, 0, 0);
  }
  return (
    <Card>
      <T variant="h2">Daily reminders</T>
      <T variant="caption" color={colors.textMuted}>
        Two nudges. Set to your device’s local time.
      </T>
      {(['morning', 'evening'] as const).map((slot) => (
        <View key={slot} style={layout.between}>
          <View style={{ flex: 1 }}>
            <T variant="label">{slot === 'morning' ? 'Rise and grind' : 'Day check'}</T>
            <Button
              label={`${String(settings[slot].hour).padStart(2, '0')}:${String(settings[slot].minute).padStart(2, '0')} · Change`}
              variant="ghost"
              style={{ alignSelf: 'flex-start', marginLeft: -12 }}
              disabled={!loaded || Platform.OS === 'web'}
              onPress={() => setPicker(slot)}
            />
          </View>
          <Switch
            accessibilityLabel={`${slot} reminder`}
            value={settings[slot].enabled}
            disabled={!loaded || action.busy || Platform.OS === 'web'}
            trackColor={{ true: colors.primary, false: colors.border }}
            onValueChange={(enabled) => {
              void update({ ...settings, [slot]: { ...settings[slot], enabled } });
            }}
          />
        </View>
      ))}
      {picker && Platform.OS === 'android' ? (
        <DateTimePicker
          value={pickerDate}
          mode="time"
          is24Hour
          onChange={(event, date) => {
            const slot = picker;
            setPicker(null);
            if (event.type === 'set' && date)
              void update({
                ...settings,
                [slot]: { ...settings[slot], hour: date.getHours(), minute: date.getMinutes() },
              });
          }}
        />
      ) : null}
      <Button
        label={Platform.OS === 'web' ? 'Reminders are available on Android' : 'Allow notifications'}
        variant="secondary"
        disabled={Platform.OS === 'web' || !loaded}
        loading={action.busy}
        onPress={() => {
          void action.run(async () => {
            if (!(await requestNotifications()))
              throw new Error(
                'Permission denied. Enable notifications in Android Settings → Apps → DayDuel.',
              );
            await saveReminders(settings);
          }, 'Reminders scheduled.');
        }}
      />
      {action.error ? (
        <T variant="caption" color={colors.warning}>
          {action.error}
        </T>
      ) : null}
    </Card>
  );
}
