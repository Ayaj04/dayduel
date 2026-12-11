import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useCards, usePenalties } from '../../src/hooks/useData';
import { useProfile } from '../../src/hooks/useProfile';
import { useUserId } from '../../src/hooks/useSession';
import { useAction } from '../../src/hooks/useAction';
import {
  addCard,
  completePenalty,
  deleteCard,
  getHiddenCardIds,
  hideSystemCard,
  restoreHiddenCards,
} from '../../src/api/penalties';
import { keys, queryClient } from '../../src/lib/query';
import { colors } from '../../src/theme/tokens';
import {
  Screen,
  Heading,
  T,
  Card,
  Field,
  EmptyState,
  ErrorState,
  Loading,
  layout,
} from '../../src/components/ui';
import { Button } from '../../src/components/Button';
import { DareCard } from '../../src/components/DareCard';
import { CharacterSticker } from '../../src/components/CharacterSticker';
import { hasCharacterAvatar } from '../../src/avatars/catalog';
import { Sheet } from '../../src/components/Sheet';
import { Celebrate } from '../../src/components/Celebrate';
import type { DareCategory, Penalty } from '../../src/types/db';
export default function Dares() {
  const [tab, setTab] = useState<'pending' | 'done' | 'pool'>('pending'),
    [create, setCreate] = useState(false),
    [title, setTitle] = useState(''),
    [description, setDescription] = useState(''),
    [category, setCategory] = useState<DareCategory>('fun');
  const [seen, setSeen] = useState<string[] | null>(null),
    [reveal, setReveal] = useState<Penalty | null>(null),
    [celebrate, setCelebrate] = useState(false),
    [deleting, setDeleting] = useState<string | null>(null);
  const penalties = usePenalties(),
    profile = useProfile(),
    cards = useCards(),
    id = useUserId(),
    action = useAction(),
    rotation = useSharedValue(-90);
  const hiddenCards = useQuery({
    queryKey: keys.hiddenCards(id),
    queryFn: () => getHiddenCardIds(id),
    enabled: !!id,
  });
  const deletingCard = cards.data?.find((card) => card.id === deleting);
  const flipStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 800 }, { rotateY: `${rotation.value}deg` }],
  }));
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(`seen-dares:${id}`)
      .then((raw) => {
        if (active) setSeen(raw ? (JSON.parse(raw) as string[]) : []);
      })
      .catch(() => {
        if (active) setSeen([]);
      });
    return () => {
      active = false;
    };
  }, [id]);
  useEffect(() => {
    if (!seen || reveal) return;
    const next = penalties.data?.find((p) => p.status === 'pending' && !seen.includes(p.id));
    if (next) {
      setReveal(next);
      rotation.value = -90;
      rotation.value = withSpring(0, { damping: 14 });
    }
  }, [seen, penalties.data, reveal, rotation]);
  const closeReveal = () => {
    if (!reveal) return;
    const next = [...(seen ?? []), reveal.id];
    setSeen(next);
    setReveal(null);
    void AsyncStorage.setItem(`seen-dares:${id}`, JSON.stringify(next)).catch(() => {});
  };
  const filtered = penalties.data?.filter((p) => p.status === tab) ?? [];
  return (
    <>
      <Screen>
        <Heading
          title="A little accountability"
          subtitle="Miss a goal. Take a dare. Come back stronger."
        />
        {hasCharacterAvatar(profile.data?.avatar_emoji) ? (
          <Card style={{ borderColor: colors.primary, backgroundColor: colors.surfaceHigh }}>
            <View style={layout.row}>
              <CharacterSticker
                pose={tab === 'done' ? 'goalDone' : 'excited'}
                size={90}
                avatar={profile.data.avatar_emoji}
              />
              <View style={{ flex: 1, gap: 5 }}>
                <T variant="caption" color={colors.primaryLight} style={{ letterSpacing: 1.3 }}>
                  DARE TO TRY
                </T>
                <T variant="h2">
                  {tab === 'done' ? 'Every comeback counts.' : 'Make the challenge yours.'}
                </T>
              </View>
            </View>
          </Card>
        ) : null}
        <Button
          label="Create dare"
          icon="plus"
          onPress={() => {
            setTitle('');
            setDescription('');
            setCreate(true);
          }}
        />
        <View style={layout.row}>
          {(['pending', 'done', 'pool'] as const).map((t) => (
            <Button
              key={t}
              label={t === 'pool' ? 'Card pool' : t === 'pending' ? 'Pending' : 'Done'}
              variant={tab === t ? 'primary' : 'secondary'}
              style={{ flex: 1 }}
              onPress={() => setTab(t)}
            />
          ))}
        </View>
        {tab !== 'pool' ? (
          penalties.isPending ? (
            <Loading />
          ) : penalties.error ? (
            <ErrorState
              retry={() => {
                void penalties.refetch();
              }}
            />
          ) : filtered.length ? (
            filtered.map((p) => (
              <DareCard
                key={p.id}
                penalty={p}
                busy={action.busy}
                characterSelected={hasCharacterAvatar(profile.data?.avatar_emoji)}
                avatar={
                  hasCharacterAvatar(profile.data?.avatar_emoji) ? profile.data.avatar_emoji : null
                }
                complete={() => {
                  void action.run(async () => {
                    await completePenalty(p.id, id);
                    await queryClient.invalidateQueries({ queryKey: keys.penalties(id) });
                    setCelebrate(true);
                    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
                      () => {},
                    );
                  }, 'Dare done. Respect!');
                }}
              />
            ))
          ) : (
            <EmptyState
              icon={tab === 'done' ? 'check' : 'dares'}
              title={
                tab === 'done' ? 'Your comeback starts here.' : 'No dares. Keep the streak alive!'
              }
              description={
                tab === 'done'
                  ? 'Completed dares will live here.'
                  : 'Missed days get a playful challenge when the next day starts.'
              }
            />
          )
        ) : cards.isPending ? (
          <Loading />
        ) : cards.error ? (
          <ErrorState
            retry={() => {
              void cards.refetch();
            }}
          />
        ) : (
          <>
            <T variant="caption" color={colors.textMuted}>
              Remove a predefined dare from your pool, or delete a card you created. Assigned dares
              keep their saved details.
            </T>
            {hiddenCards.data?.length ? (
              <Button
                label={`Restore ${hiddenCards.data.length} removed dare${hiddenCards.data.length === 1 ? '' : 's'}`}
                variant="secondary"
                loading={action.busy}
                onPress={() => {
                  void action.run(async () => {
                    await restoreHiddenCards(id);
                    await Promise.all([
                      queryClient.invalidateQueries({ queryKey: keys.cards(id) }),
                      queryClient.invalidateQueries({ queryKey: keys.hiddenCards(id) }),
                    ]);
                  }, 'Dares restored.');
                }}
              />
            ) : null}
            {cards.data
              .filter(
                (c) => profile.data?.partner_space_enabled || c.is_system || c.created_by === id,
              )
              .map((c) => (
                <Card key={c.id}>
                  <View style={layout.between}>
                    <T variant="caption" color={colors.primaryLight}>
                      {c.category.toUpperCase()} ·{' '}
                      {c.is_system
                        ? 'SYSTEM'
                        : c.created_by === id
                          ? 'YOUR CARD'
                          : 'PARTNER’S CARD'}
                    </T>
                    {c.is_system || c.created_by === id ? (
                      <Button
                        label={c.is_system ? 'Remove' : 'Delete'}
                        variant="danger"
                        onPress={() => setDeleting(c.id)}
                      />
                    ) : null}
                  </View>
                  <T variant="h2">{c.title}</T>
                  {c.description ? <T color={colors.textMuted}>{c.description}</T> : null}
                </Card>
              ))}
          </>
        )}
      </Screen>
      <Sheet title="Add some friendly stakes" visible={create} onClose={() => setCreate(false)}>
        <Field
          label="Dare title"
          value={title}
          onChangeText={setTitle}
          maxLength={100}
          placeholder="e.g. Make your partner breakfast"
        />
        <Field
          label="Description"
          value={description}
          onChangeText={setDescription}
          maxLength={500}
          multiline
        />
        <View style={layout.wrap}>
          {(['fitness', 'study', 'fun', 'social'] as DareCategory[]).map((c) => (
            <Button
              key={c}
              label={c}
              variant={category === c ? 'primary' : 'secondary'}
              onPress={() => setCategory(c)}
            />
          ))}
        </View>
        <Button
          label="Add to the pool"
          loading={action.busy}
          onPress={() => {
            void action.run(async () => {
              await addCard(id, title, description, category);
              await queryClient.invalidateQueries({ queryKey: keys.cards(id) });
              setCreate(false);
            }, 'Dare added.');
          }}
        />
      </Sheet>
      <Sheet title="A new dare awaits" visible={!!reveal} onClose={closeReveal}>
        {reveal ? (
          <Animated.View style={flipStyle}>
            <Card style={{ borderColor: colors.primary, paddingVertical: 32 }}>
              {hasCharacterAvatar(profile.data?.avatar_emoji) ? (
                <View style={{ alignItems: 'center' }}>
                  <CharacterSticker
                    pose="surprised"
                    size={140}
                    avatar={profile.data.avatar_emoji}
                  />
                </View>
              ) : null}
              <T variant="h1" style={{ textAlign: 'center' }}>
                {reveal.title}
              </T>
              <T color={colors.textMuted} style={{ textAlign: 'center' }}>
                {reveal.description}
              </T>
              <Button label="Challenge accepted" onPress={closeReveal} />
            </Card>
          </Animated.View>
        ) : null}
      </Sheet>
      <Sheet
        title={deletingCard?.is_system ? 'Remove this predefined dare?' : 'Delete this dare card?'}
        visible={!!deleting}
        onClose={() => setDeleting(null)}
      >
        <T color={colors.textMuted}>
          {deletingCard?.is_system
            ? 'This card will stop appearing in your pool or future automatic dares. You can restore it later.'
            : 'Already assigned dares will keep their title and description.'}
        </T>
        <Button
          label={deletingCard?.is_system ? 'Remove for me' : 'Delete card'}
          variant="danger"
          loading={action.busy}
          onPress={() => {
            void action.run(async () => {
              if (!deleting || !deletingCard) return;
              if (deletingCard.is_system) await hideSystemCard(id, deleting);
              else await deleteCard(deleting, id);
              await Promise.all([
                queryClient.invalidateQueries({ queryKey: keys.cards(id) }),
                queryClient.invalidateQueries({ queryKey: keys.hiddenCards(id) }),
              ]);
              setDeleting(null);
            });
          }}
        />
      </Sheet>
      {celebrate ? <Celebrate onDone={() => setCelebrate(false)} /> : null}
    </>
  );
}
