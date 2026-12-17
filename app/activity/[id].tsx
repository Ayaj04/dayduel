import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { format, parseISO } from 'date-fns';
import { useActivities, useDeleteLog, useLogs } from '../../src/hooks/useData';
import { refreshScores } from '../../src/hooks/useData';
import { useProfile } from '../../src/hooks/useProfile';
import { useUserId } from '../../src/hooks/useSession';
import { updatePartnerDescription } from '../../src/api/logs';
import { useAction } from '../../src/hooks/useAction';
import {
  Screen,
  Heading,
  T,
  Card,
  EmptyState,
  ErrorState,
  Loading,
  Field,
  layout,
} from '../../src/components/ui';
import { Button } from '../../src/components/Button';
import { Sheet } from '../../src/components/Sheet';
import { colors } from '../../src/theme/tokens';
export default function ActivityDetail() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    userId = useUserId(),
    profile = useProfile(),
    activities = useActivities(),
    logs = useLogs(),
    remove = useDeleteLog(),
    action = useAction();
  const [deleting, setDeleting] = useState<string | null>(null);
  const [sharingLog, setSharingLog] = useState<string | null>(null);
  const [sharedDescription, setSharedDescription] = useState('');
  const activity = activities.data?.find((a) => a.id === id),
    entries = logs.data?.filter((l) => l.activity_id === id) ?? [];
  return (
    <Screen>
      <Heading
        title={activity?.name ?? 'Goal details'}
        subtitle="Today’s entries · tap delete to undo a log"
        back
      />
      {activities.isPending || logs.isPending ? (
        <Loading />
      ) : activities.error || logs.error ? (
        <ErrorState
          retry={() => {
            void logs.refetch();
            void activities.refetch();
          }}
        />
      ) : !activity ? (
        <EmptyState title="This goal isn’t available." />
      ) : (
        <>
          <Card>
            <T variant="caption" color={colors.textMuted}>
              LOGGED TODAY
            </T>
            <T variant="display" color={colors[activity.category]}>
              {entries.reduce((sum, l) => sum + l.value, 0)}{' '}
              <T color={colors.textMuted}>
                {activity.unit === 'minutes' ? 'min' : activity.unit === 'count' ? 'count' : 'done'}
              </T>
            </T>
            <T color={colors.textMuted}>
              Target: {activity.direction === 'at_most' ? 'at most' : 'at least'}{' '}
              {activity.daily_target}
            </T>
          </Card>
          {entries.length ? (
            entries.map((log) => (
              <Card key={log.id}>
                <View style={layout.between}>
                  <View style={{ flex: 1 }}>
                    <T variant="h2">
                      +{log.value} {activity.unit === 'minutes' ? 'min' : ''}
                    </T>
                    <T variant="caption" color={colors.textMuted}>
                      {format(parseISO(log.created_at), 'h:mm a')} ·{' '}
                      {log.source === 'timer' ? 'Focus timer' : 'Manual entry'}
                    </T>
                  </View>
                  <Button
                    label="Delete"
                    variant="danger"
                    icon="trash"
                    onPress={() => setDeleting(log.id)}
                  />
                </View>
                {log.note ? <T color={colors.textMuted}>{log.note}</T> : null}
                {profile.data?.share_activity_details ? (
                  <Button
                    label={
                      log.partner_description
                        ? 'Edit partner description'
                        : 'Add partner description'
                    }
                    variant="secondary"
                    onPress={() => {
                      setSharingLog(log.id);
                      setSharedDescription(log.partner_description ?? '');
                    }}
                  />
                ) : null}
              </Card>
            ))
          ) : (
            <EmptyState
              title="Abhi shuru karo!"
              description="Your first entry is one small win away."
            />
          )}
        </>
      )}
      <Sheet visible={!!deleting} title="Delete this entry?" onClose={() => setDeleting(null)}>
        <T color={colors.textMuted}>Today’s progress and score will be recalculated.</T>
        <Button
          label="Delete entry"
          variant="danger"
          loading={action.busy}
          onPress={() => {
            void action.run(async () => {
              if (deleting) await remove.mutateAsync(deleting);
              setDeleting(null);
            }, 'Entry removed.');
          }}
        />
      </Sheet>
      <Sheet
        visible={!!sharingLog}
        title="Description for your partner"
        onClose={() => setSharingLog(null)}
      >
        <T color={colors.textMuted}>
          Only the text below is shared. Your private note or meal name is never copied
          automatically. Clear the text to remove a previously shared description.
        </T>
        <Field
          label="Shared description"
          value={sharedDescription}
          onChangeText={setSharedDescription}
          maxLength={500}
          multiline
        />
        <Button
          label="Save shared description"
          loading={action.busy}
          onPress={() => {
            void action.run(async () => {
              if (!sharingLog) return;
              await updatePartnerDescription(sharingLog, userId, sharedDescription);
              await refreshScores(userId);
              setSharingLog(null);
            }, 'Partner description updated.');
          }}
        />
      </Sheet>
    </Screen>
  );
}
