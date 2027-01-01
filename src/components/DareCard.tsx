import { View } from 'react-native';
import type { Penalty } from '../types/db';
import type { DareReasonSummary } from '../lib/dareReasons';
import { prettyDate, today } from '../lib/dates';
import { colors } from '../theme/tokens';
import { Button } from './Button';
import { Card, T, layout } from './ui';
import { Icon } from './Icon';
import { CharacterSticker } from './CharacterSticker';
import { DareReason } from './DareReason';
import type { AvatarId } from '../avatars/catalog';
export function DareCard({
  penalty,
  complete,
  remove,
  busy,
  characterSelected,
  avatar,
  showPartnerAttribution,
  reasonSummary,
  reasonLoading,
  reasonFailed,
}: {
  penalty: Penalty;
  complete: () => void;
  remove: () => void;
  busy: boolean;
  characterSelected: boolean;
  avatar?: AvatarId | null;
  showPartnerAttribution: boolean;
  reasonSummary?: DareReasonSummary;
  reasonLoading: boolean;
  reasonFailed: boolean;
}) {
  const overdue = penalty.status === 'pending' && penalty.due_date < today();
  return (
    <Card style={overdue ? { borderColor: colors.danger } : undefined}>
      <View style={layout.between}>
        <T variant="caption" color={overdue ? colors.danger : colors.primaryLight}>
          {penalty.status === 'done'
            ? 'CHALLENGE COMPLETE'
            : overdue
              ? 'OVERDUE · YOUR MOVE'
              : 'CHALLENGE ACCEPTED?'}
        </T>
        {characterSelected ? (
          <CharacterSticker
            pose={penalty.status === 'done' ? 'excited' : 'surprised'}
            size={64}
            avatar={avatar}
          />
        ) : (
          <Icon
            name={penalty.status === 'done' ? 'check' : 'dares'}
            color={penalty.status === 'done' ? colors.success : colors.primaryLight}
          />
        )}
      </View>
      <T variant="h2">{penalty.title}</T>
      {penalty.description ? <T color={colors.textMuted}>{penalty.description}</T> : null}
      {showPartnerAttribution && penalty.assigned_by ? (
        <T variant="caption" color={colors.primaryLight}>
          Chosen by your partner
        </T>
      ) : null}
      <T variant="caption" color={colors.textMuted}>
        {penalty.assignment_source === 'partner_choice_token'
          ? 'Personal dare you accepted'
          : penalty.assignment_source === 'partner_extra'
            ? 'Extra dare from your partner'
            : penalty.assignment_source === 'partner_pool_selection'
              ? 'Chosen from the shared pool'
              : 'Selected automatically'}
      </T>
      <T variant="caption" color={overdue ? colors.danger : colors.textMuted}>
        {penalty.assignment_source === 'partner_extra'
          ? 'Extra dare'
          : `For ${prettyDate(penalty.source_date)}`}{' '}
        · Target {prettyDate(penalty.due_date)}
        {overdue ? ' · Still pending' : ''}
      </T>
      {penalty.assignment_source !== 'partner_extra' ? (
        <DareReason
          sourceDate={penalty.source_date}
          summary={reasonSummary}
          loading={reasonLoading}
          failed={reasonFailed}
        />
      ) : null}
      {penalty.status === 'pending' ? (
        <Button label="Mark done" icon="check" onPress={complete} loading={busy} />
      ) : null}
      <Button label="Delete dare" variant="danger" onPress={remove} disabled={busy} />
    </Card>
  );
}
