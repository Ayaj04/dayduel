import { router } from 'expo-router';
import { View } from 'react-native';
import { usePartnerState } from '../hooks/usePartnerState';
import { useTodaySummary } from '../hooks/useTodaySummary';
import { useLockStore } from '../store/lockStore';
import { today } from '../lib/dates';
import { Card, T, Loading, ErrorState, layout } from './ui';
import { Button } from './Button';
import { Icon } from './Icon';
import { ProfilePortrait } from './ProfilePortrait';
import { colors } from '../theme/tokens';
export function PartnerWidget() {
  const partner = usePartnerState(),
    configured = useLockStore((s) => s.configured),
    { summary } = useTodaySummary();
  if (partner.state === 'loading' || partner.loading) return <Loading label="Checking your duo…" />;
  if (partner.error) return <ErrorState retry={partner.retry} />;
  if (partner.state === 'visible') {
    const score = partner.summaries?.find((s) => s.summary_date === today())?.points ?? 0;
    return (
      <Card style={{ backgroundColor: colors.surface, borderColor: colors.success, padding: 18 }}>
        <T
          variant="caption"
          color={colors.success}
          style={{ letterSpacing: 1.5, fontWeight: '700' }}
        >
          YOUR FRIENDLY RIVALRY
        </T>
        <View style={layout.row}>
          <View style={{ flex: 1, gap: 3 }}>
            <T variant="h2">Keep the momentum together</T>
            <T variant="caption" color={colors.textMuted}>
              Today’s score
            </T>
          </View>
          {partner.profile ? <ProfilePortrait profile={partner.profile} size={58} /> : null}
        </View>
        <View style={layout.between}>
          <T variant="label" color={colors.success}>
            You {summary?.points ?? 0}
          </T>
          <T variant="caption" color={colors.textMuted}>
            VS
          </T>
          <T variant="label" color={colors.primaryLight}>
            Partner {score}
          </T>
        </View>
        <Button
          label="Open duel"
          icon="duel"
          variant="secondary"
          onPress={() => router.push('/(tabs)/duel')}
        />
      </Card>
    );
  }
  const content =
    partner.state === 'no_partnership'
      ? {
          title: 'Better with a little rivalry.',
          text: 'Pair up and make every day count.',
          button: 'Pair up',
          path: '/partner/pair' as const,
        }
      : partner.state === 'pending'
        ? {
            title: 'Your invite is ready',
            text: partner.pairing.data?.invite_code ?? '',
            button: 'View invite',
            path: '/partner/pair' as const,
          }
        : {
            title: 'Partner view is locked',
            text: configured
              ? 'Unlock to see your partner’s progress.'
              : 'Set a PIN to view shared progress on this device.',
            button: configured ? 'Unlock' : 'Set PIN',
            path: configured ? ('/partner/unlock' as const) : ('/partner/pin-setup' as const),
          };
  return (
    <Card style={{ padding: 18, borderColor: colors.success }}>
      <T variant="caption" color={colors.success} style={{ letterSpacing: 1.5, fontWeight: '700' }}>
        BETTER TOGETHER
      </T>
      <View style={layout.row}>
        <Icon name={partner.state === 'locked' ? 'lock' : 'duel'} color={colors.primaryLight} />
        <View style={{ flex: 1, gap: 4 }}>
          <T variant="label">{content.title}</T>
          <T variant="caption" color={colors.textMuted}>
            {content.text}
          </T>
        </View>
        {content.button && content.path ? (
          <Button
            label={content.button}
            variant="secondary"
            onPress={() => router.push(content.path)}
          />
        ) : null}
      </View>
    </Card>
  );
}
