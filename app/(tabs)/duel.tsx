import { useState } from 'react';
import { Redirect } from 'expo-router';
import { View } from 'react-native';
import { usePartnerState } from '../../src/hooks/usePartnerState';
import { useSummaries, useCards } from '../../src/hooks/useData';
import { useProfile } from '../../src/hooks/useProfile';
import { useUserId } from '../../src/hooks/useSession';
import { useAction } from '../../src/hooks/useAction';
import { givePartnerDare } from '../../src/api/penalties';
import { keys, queryClient } from '../../src/lib/query';
import { weekStart, today, shiftDate, prettyDate } from '../../src/lib/dates';
import { weeklyPoints, streak, goalPercent } from '../../src/lib/scoring';
import { Screen, Heading, Card, T, ErrorState, Loading, layout } from '../../src/components/ui';
import { Button } from '../../src/components/Button';
import { PartnerWidget } from '../../src/components/PartnerWidget';
import { DuelBar } from '../../src/components/DuelBar';
import { DayBars } from '../../src/components/DayBars';
import { StatChip } from '../../src/components/StatChip';
import { Sheet } from '../../src/components/Sheet';
import { hasCharacterAvatar } from '../../src/avatars/catalog';
import { CharacterSticker } from '../../src/components/CharacterSticker';
import { colors } from '../../src/theme/tokens';
export default function Duel() {
  const [offset, setOffset] = useState(0),
    [givingDate, setGivingDate] = useState<string | null>(null),
    partner = usePartnerState(),
    mine = useSummaries(),
    profile = useProfile(),
    cards = useCards(),
    id = useUserId(),
    action = useAction();
  const start = shiftDate(weekStart(today()), offset * 7),
    end = shiftDate(start, 6);
  const myPoints = weeklyPoints(mine.data ?? [], start),
    theirPoints = weeklyPoints(partner.summaries ?? [], start),
    difference = myPoints - theirPoints;
  const myWeek = (mine.data ?? []).filter((s) => s.summary_date >= start && s.summary_date <= end),
    theirWeek = (partner.summaries ?? []).filter(
      (s) => s.summary_date >= start && s.summary_date <= end,
    );
  const replaceable = (partner.penalties ?? []).filter(
    (penalty) =>
      penalty.status === 'pending' &&
      !penalty.assigned_by &&
      theirWeek.some(
        (day) =>
          day.summary_date === penalty.source_date &&
          day.is_closed &&
          (day.day_status === 'missed' || day.day_status === 'partial'),
      ),
  );
  if (profile.data && !profile.data.partner_space_enabled) return <Redirect href="/(tabs)/today" />;
  return (
    <Screen>
      <Heading title="The weekly duel" subtitle="Two players. Seven days. Make them count." />
      <View style={layout.between}>
        <Button
          label="Previous"
          accessibilityLabel="Previous week"
          icon="back"
          variant="ghost"
          disabled={offset <= -8}
          onPress={() => setOffset(offset - 1)}
        />
        <T variant="label">
          {prettyDate(start)} – {prettyDate(end)}
        </T>
        <Button
          label="Next"
          accessibilityLabel="Next week"
          icon="next"
          variant="ghost"
          disabled={offset >= 0}
          onPress={() => setOffset(offset + 1)}
        />
      </View>
      {partner.state !== 'visible' ? (
        <PartnerWidget />
      ) : mine.isPending || partner.loading ? (
        <Loading label="Loading this week’s duel…" />
      ) : mine.error || partner.error ? (
        <ErrorState
          retry={() => {
            void mine.refetch();
            partner.retry();
          }}
        />
      ) : (
        <>
          <Card style={{ backgroundColor: colors.surfaceHigh, borderColor: colors.success }}>
            <T
              variant="caption"
              color={colors.success}
              style={{ letterSpacing: 1.6, fontWeight: '700' }}
            >
              THIS WEEK'S MATCH
            </T>
            <View style={layout.between}>
              <View style={{ alignItems: 'center', flex: 1, gap: 8 }}>
                {hasCharacterAvatar(profile.data?.avatar_emoji) ? (
                  <CharacterSticker
                    pose={difference >= 0 ? 'sportsWin' : 'focused'}
                    size={72}
                    avatar={profile.data.avatar_emoji}
                  />
                ) : null}
                <T variant="label">You</T>
                <T variant="display" color={colors.success}>
                  {myPoints}
                </T>
              </View>
              <T color={colors.textMuted}>VS</T>
              <View style={{ alignItems: 'center', flex: 1, gap: 8 }}>
                {hasCharacterAvatar(partner.profile?.avatar_emoji) ? (
                  <CharacterSticker
                    pose={difference <= 0 ? 'sportsWin' : 'focused'}
                    size={72}
                    avatar={partner.profile.avatar_emoji}
                  />
                ) : null}
                <T variant="label">{partner.profile?.display_name}</T>
                <T variant="display" color={colors.primaryLight}>
                  {theirPoints}
                </T>
              </View>
            </View>
            <DuelBar mine={myPoints} theirs={theirPoints} />
            <T
              variant="h2"
              style={{ textAlign: 'center' }}
              color={difference >= 0 ? colors.success : colors.primaryLight}
            >
              {difference === 0
                ? 'Draw. The next move is yours.'
                : difference > 0
                  ? `✨ You lead by ${difference}`
                  : `Partner leads by ${-difference}`}
            </T>
            <T variant="caption" color={colors.textMuted} style={{ textAlign: 'center' }}>
              Out of 700 points this week
            </T>
          </Card>
          {hasCharacterAvatar(profile.data?.avatar_emoji) ||
          hasCharacterAvatar(partner.profile?.avatar_emoji) ? (
            <Card>
              <View style={layout.row}>
                <CharacterSticker
                  pose="teamPartner"
                  size={90}
                  avatar={
                    hasCharacterAvatar(profile.data?.avatar_emoji)
                      ? profile.data.avatar_emoji
                      : hasCharacterAvatar(partner.profile?.avatar_emoji)
                        ? partner.profile.avatar_emoji
                        : null
                  }
                />
                <T style={{ flex: 1 }}>Better together, even when you compete.</T>
              </View>
            </Card>
          ) : null}
          {replaceable.length ? (
            <Card>
              <T variant="h2">Choose your partner’s dare</T>
              <T color={colors.textMuted}>
                Replace the automatic dare for one missed day. You can choose once for each day.
              </T>
              {replaceable.map((penalty) => (
                <View key={penalty.id} style={layout.between}>
                  <T style={{ flex: 1 }}>
                    {prettyDate(penalty.source_date)} · {penalty.title}
                  </T>
                  <Button
                    label="Give dare"
                    variant="secondary"
                    onPress={() => setGivingDate(penalty.source_date)}
                  />
                </View>
              ))}
            </Card>
          ) : null}
          <Card>
            <View style={layout.between}>
              <T variant="h2">Day by day</T>
              <T variant="caption">
                <T color={colors.success}>● You</T> <T color={colors.primaryLight}>● Partner</T>
              </T>
            </View>
            <DayBars start={start} mine={myWeek} theirs={theirWeek} />
          </Card>
          <Card>
            <View style={layout.between}>
              <T variant="label">This week</T>
              <T variant="caption" color={colors.textMuted}>
                You / Partner
              </T>
            </View>
            {[
              [
                'Current streak',
                `${streak(mine.data ?? [], today())} / ${streak(partner.summaries ?? [], today())}`,
              ],
              [
                'Days won',
                `${myWeek.filter((s) => s.day_status === 'won').length} / ${theirWeek.filter((s) => s.day_status === 'won').length}`,
              ],
              ['Goals met', `${goalPercent(myWeek)}% / ${goalPercent(theirWeek)}%`],
            ].map(([label, value]) => (
              <View key={label} style={layout.between}>
                <T color={colors.textMuted}>{label}</T>
                <T variant="label">{value}</T>
              </View>
            ))}
          </Card>
          <T variant="h2">Last four weeks</T>
          <View style={layout.wrap}>
            {[4, 3, 2, 1].map((weeks) => {
              const date = shiftDate(weekStart(today()), -weeks * 7),
                a = weeklyPoints(mine.data ?? [], date),
                b = weeklyPoints(partner.summaries ?? [], date);
              return (
                <StatChip
                  key={date}
                  label={`${prettyDate(date)} · ${a > b ? 'W' : a < b ? 'L' : 'D'}`}
                  color={a > b ? colors.success : a < b ? colors.danger : colors.textMuted}
                />
              );
            })}
          </View>
          {partner.penalties?.some((p) => p.status === 'pending') ? (
            <Card>
              <T variant="h2">Partner’s pending dares</T>
              {partner.penalties
                .filter((p) => p.status === 'pending')
                .map((p) => (
                  <View key={p.id}>
                    <T>{p.title}</T>
                    <T
                      variant="caption"
                      color={p.due_date < today() ? colors.danger : colors.textMuted}
                    >
                      Due {prettyDate(p.due_date)}
                    </T>
                  </View>
                ))}
            </Card>
          ) : null}
        </>
      )}
      <Sheet
        title="Give your partner a dare"
        visible={!!givingDate}
        onClose={() => setGivingDate(null)}
      >
        <T color={colors.textMuted}>
          Choose one card to replace the automatic dare for{' '}
          {givingDate ? prettyDate(givingDate) : 'this day'}.
        </T>
        {cards.isPending ? (
          <Loading />
        ) : cards.error ? (
          <ErrorState
            retry={() => {
              void cards.refetch();
            }}
          />
        ) : (
          cards.data?.map((card) => (
            <Button
              key={card.id}
              label={card.title}
              variant="secondary"
              loading={action.busy}
              onPress={() => {
                if (!givingDate) return;
                void action.run(async () => {
                  await givePartnerDare(givingDate, card.id);
                  await queryClient.invalidateQueries({ queryKey: keys.partner(id) });
                  setGivingDate(null);
                }, 'Dare sent to your partner.');
              }}
            />
          ))
        )}
        {action.error ? <T color={colors.danger}>{action.error}</T> : null}
      </Sheet>
    </Screen>
  );
}
