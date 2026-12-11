import { router } from 'expo-router';
import { View } from 'react-native';
import { useActivities } from '../../src/hooks/useData';
import {
  Screen,
  Heading,
  T,
  Card,
  Loading,
  ErrorState,
  EmptyState,
  layout,
} from '../../src/components/ui';
import { Button } from '../../src/components/Button';
import { Icon } from '../../src/components/Icon';
import { colors } from '../../src/theme/tokens';
export default function Goals() {
  const query = useActivities(),
    budget =
      query.data?.filter((a) => a.is_active).reduce((sum, a) => sum + a.points_weight, 0) ?? 0;
  return (
    <Screen>
      <Heading
        title="Your goals"
        subtitle={`${budget} / 80 goal points allocated · +20 perfect-day bonus`}
        back
      />
      <Button label="Add a goal" icon="plus" onPress={() => router.push('/goals/edit')} />
      {query.isPending ? (
        <Loading />
      ) : query.error ? (
        <ErrorState
          retry={() => {
            void query.refetch();
          }}
        />
      ) : !query.data.length ? (
        <EmptyState title="What do you want to work on?" />
      ) : (
        query.data.map((activity) => (
          <Card key={activity.id} style={{ opacity: activity.is_active ? 1 : 0.55 }}>
            <View style={layout.row}>
              <Icon name={activity.category} color={colors[activity.category]} />
              <View style={{ flex: 1 }}>
                <T variant="h2">{activity.name}</T>
                <T variant="caption" color={colors.textMuted}>
                  {activity.direction === 'at_most' ? 'Limit' : 'Target'}: {activity.daily_target}{' '}
                  {activity.unit} · {activity.points_weight} pts
                  {activity.is_active ? '' : ' · Archived'}
                </T>
              </View>
              <Button
                label="Edit"
                variant="ghost"
                onPress={() =>
                  router.push({ pathname: '/goals/edit', params: { id: activity.id } })
                }
              />
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}
