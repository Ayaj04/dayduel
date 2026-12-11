import { useState } from 'react';
import { View } from 'react-native';
import { format, isValid, parseISO } from 'date-fns';
import { useHolidays } from '../src/hooks/useData';
import { useUserId } from '../src/hooks/useSession';
import { useAction } from '../src/hooks/useAction';
import { scheduleHoliday, cancelHoliday } from '../src/api/holidays';
import { keys, queryClient } from '../src/lib/query';
import { today, shiftDate, prettyDate } from '../src/lib/dates';
import { Screen, Heading, Card, Field, T, Loading, ErrorState, layout } from '../src/components/ui';
import { Button } from '../src/components/Button';
import { colors } from '../src/theme/tokens';
export default function Holidays() {
  const id = useUserId(),
    query = useHolidays(),
    action = useAction();
  const [date, setDate] = useState(shiftDate(today(), 1));
  const candidate = parseISO(date);
  const month = isValid(candidate) ? format(candidate, 'yyyy-MM') : '';
  const monthCount = query.data?.filter((h) => h.holiday_date.startsWith(month)).length ?? 0;
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: keys.holidays(id) });
    await queryClient.invalidateQueries({ queryKey: keys.summaries(id) });
  };
  return (
    <Screen>
      <Heading title="Plan a holiday" subtitle="Take a day off without losing your streak." back />
      <Card>
        <T variant="h2">Three per month</T>
        <T color={colors.textMuted}>
          Declare a holiday at least one day before it starts. Goals, points and dares pause; your
          streak stays safe.
        </T>
        <Field
          label="Holiday date (YYYY-MM-DD)"
          value={date}
          onChangeText={setDate}
          placeholder="2026-12-25"
        />
        <T variant="caption" color={colors.textMuted}>
          {month
            ? `${monthCount} of 3 used in ${format(candidate, 'MMMM yyyy')}`
            : 'Enter a valid date.'}
        </T>
        <Button
          label="Schedule holiday"
          loading={action.busy}
          onPress={() => {
            void action.run(async () => {
              if (
                !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
                !isValid(candidate) ||
                format(candidate, 'yyyy-MM-dd') !== date
              )
                throw new Error('Enter a valid date as YYYY-MM-DD.');
              if (date <= today()) throw new Error('Choose tomorrow or a later date.');
              await scheduleHoliday(date);
              await refresh();
            }, 'Holiday scheduled.');
          }}
        />
        {action.error ? <T color={colors.danger}>{action.error}</T> : null}
      </Card>
      {query.isPending ? (
        <Loading />
      ) : query.error ? (
        <ErrorState
          retry={() => {
            void query.refetch();
          }}
        />
      ) : query.data?.length ? (
        query.data.map((h) => (
          <Card key={h.holiday_date}>
            <View style={layout.between}>
              <T variant="h2">{prettyDate(h.holiday_date, 'd MMMM yyyy')}</T>
              {h.holiday_date > today() ? (
                <Button
                  label="Cancel"
                  variant="ghost"
                  loading={action.busy}
                  onPress={() => {
                    void action.run(async () => {
                      await cancelHoliday(h.holiday_date);
                      await refresh();
                    });
                  }}
                />
              ) : null}
            </View>
          </Card>
        ))
      ) : (
        <Card>
          <T color={colors.textMuted}>No holidays scheduled yet.</T>
        </Card>
      )}
    </Screen>
  );
}
