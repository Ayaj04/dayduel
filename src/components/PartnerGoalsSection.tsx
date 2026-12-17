import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { prettyDate, shiftDate, today, weekStart } from '../lib/dates';
import type { Profile, Summary } from '../types/db';
import { colors } from '../theme/tokens';
import { Card, T, layout } from './ui';
import { Button } from './Button';
import { ProfilePortrait } from './ProfilePortrait';
import { PartnerGoalCard } from './PartnerGoalCard';

export function PartnerGoalsSection({
  viewerId,
  partner,
  summaries,
  start,
  onWeekChange,
}: {
  viewerId: string;
  partner: Profile;
  summaries: Summary[];
  start: string;
  onWeekChange: (week: string) => void;
}) {
  const [selectedDate, setSelectedDate] = useState(
    start === weekStart(today()) ? today() : shiftDate(start, 6),
  );
  const day = summaries.find((summary) => summary.summary_date === selectedDate);
  const dates = Array.from({ length: 7 }, (_, index) => shiftDate(start, index)).filter(
    (date) => date <= today(),
  );
  const jump = (date: string) => {
    const targetWeek = weekStart(date);
    if (targetWeek !== start) onWeekChange(targetWeek);
    else setSelectedDate(date);
  };
  const met = day?.goals_met ?? 0;
  const total = day?.goals_total ?? 0;
  const metrics = [
    ['Points', `${day?.points ?? 0}`],
    ['Completed', `${met}`],
    ['Incomplete', `${Math.max(0, total - met)}`],
    ['Goals met', `${total ? Math.round((100 * met) / total) : 0}%`],
  ];
  return (
    <View style={{ gap: 12 }}>
      <Card>
        <T variant="h2">Partner goals</T>
        <View style={layout.row}>
          <ProfilePortrait profile={partner} size={52} />
          <View style={{ flex: 1 }}>
            <T variant="label">{partner.display_name}</T>
            <T variant="caption" color={colors.textMuted}>
              {prettyDate(selectedDate, 'EEEE, d MMMM')} ·{' '}
              {day ? (day.is_closed ? day.day_status : 'In progress') : 'No summary'}
            </T>
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {metrics.map(([label, value]) => (
            <View
              key={label}
              style={{
                width: '48%',
                backgroundColor: colors.surfaceHigh,
                padding: 12,
                borderRadius: 14,
              }}
            >
              <T variant="caption" color={colors.textMuted}>
                {label}
              </T>
              <T variant="h2" color={label === 'Points' ? colors.primaryLight : colors.text}>
                {value}
              </T>
            </View>
          ))}
        </View>
        <View style={layout.row}>
          <Button
            label="Today"
            variant={selectedDate === today() ? 'primary' : 'secondary'}
            onPress={() => jump(today())}
          />
          <Button
            label="Yesterday"
            variant={selectedDate === shiftDate(today(), -1) ? 'primary' : 'secondary'}
            onPress={() => jump(shiftDate(today(), -1))}
          />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {dates.map((date) => (
            <Button
              key={date}
              label={prettyDate(date, 'EEE d')}
              accessibilityLabel={`Partner goals for ${prettyDate(date, 'EEEE, d MMMM')}`}
              variant={selectedDate === date ? 'primary' : 'secondary'}
              onPress={() => setSelectedDate(date)}
            />
          ))}
        </ScrollView>
        <T variant="caption" color={colors.textMuted}>
          Goal totals are shared with your partner. Activity entries appear only when they enable
          detail sharing.
        </T>
      </Card>
      {day ? (
        day.breakdown.length ? (
          day.breakdown.map((goal) => (
            <PartnerGoalCard
              key={`${selectedDate}:${goal.activity_id}`}
              viewerId={viewerId}
              ownerId={partner.id}
              date={selectedDate}
              goal={goal}
              isClosed={day.is_closed}
              timezone={partner.timezone}
              detailsEnabled={!!partner.share_activity_details}
            />
          ))
        ) : (
          <Card>
            <T color={colors.textMuted}>No goals were recorded for this day.</T>
          </Card>
        )
      ) : (
        <Card>
          <T color={colors.textMuted}>No shared goal summary for this day yet.</T>
        </Card>
      )}
    </View>
  );
}
