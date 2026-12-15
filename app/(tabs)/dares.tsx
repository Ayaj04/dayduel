import { useEffect, useState } from 'react';
import { View } from 'react-native';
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
  deletePenalty,
  hideSystemCard,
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
import type { DareCategory, Penalty, PenaltyCard } from '../../src/types/db';
export default function Dares() {
  const [tab, setTab] = useState<'pending' | 'done' | 'pool'>('pending'),
    [create, setCreate] = useState(false),
    [title, setTitle] = useState(''),
    [description, setDescription] = useState(''),
    [category, setCategory] = useState<DareCategory>('fun');
  const [seen, setSeen] = useState<string[] | null>(null),
    [reveal, setReveal] = useState<Penalty | null>(null),
    [celebrate, setCelebrate] = useState(false),
    [deleting, setDeleting] = useState<string | null>(null),
    [deletingPenalty, setDeletingPenalty] = useState<Penalty | null>(null);
  const penalties = usePenalties(),
    profile = useProfile(),
    cards = useCards(),
    id = useUserId(),
    action = useAction(),
    rotation = useSharedValue(-90);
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
                showPartnerAttribution={profile.data?.partner_space_enabled ?? false}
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
                remove={() => setDeletingPenalty(p)}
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
          placeholder={profile.data?.partner_space_enabled ? 'e.g. Make your partner breakfast' : 'e.g. Take a 20-minute walk'}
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
        title={deletingCard?.is_system ? 'Remove predefined dare?' : 'Permanently delete dare?'}
        visible={!!deleting}
        onClose={() => { if (!action.busy) setDeleting(null); }}
      >
        <T color={colors.textMuted}>
          {deletingCard?.is_system
            ? 'This card will stay out of your pool and future automatic dares. Existing assigned dares stay.'
            : 'This dare will be permanently deleted and cannot be restored. Already assigned dares keep their details.'}
        </T>
        <Button label="Cancel" variant="secondary" disabled={action.busy} onPress={() => setDeleting(null)} />
        <Button
          label={deletingCard?.is_system ? 'Remove for me' : 'Delete permanently'}
          variant="danger"
          loading={action.busy}
          onPress={() => {
            void action.run(async () => {
              if (!deleting || !deletingCard) return;
              try {
                if (deletingCard.is_system) await hideSystemCard(id, deleting);
                else await deleteCard(deleting, id);
              } catch {
                throw new Error("Couldn't delete the dare. Please try again.");
              }
              queryClient.setQueryData<PenaltyCard[]>(
                [...keys.cards(id), profile.data?.partner_space_enabled ?? false],
                (rows) => rows?.filter((row) => row.id !== deleting),
              );
              void queryClient.invalidateQueries({ queryKey: keys.cards(id) });
              setDeleting(null);
            }, deletingCard?.is_system ? 'Dare removed from your pool.' : 'Dare deleted permanently.');
          }}
        />
        {action.error ? <T color={colors.danger}>{action.error}</T> : null}
      </Sheet>
      <Sheet
        title="Permanently delete dare?"
        visible={!!deletingPenalty}
        onClose={() => { if (!action.busy) setDeletingPenalty(null); }}
      >
        <T color={colors.textMuted}>This dare will be permanently deleted and cannot be restored.</T>
        <Button label="Cancel" variant="secondary" disabled={action.busy} onPress={() => setDeletingPenalty(null)} />
        <Button
          label="Delete permanently"
          variant="danger"
          loading={action.busy}
          onPress={() => {
            if (!deletingPenalty) return;
            const penaltyId = deletingPenalty.id;
            void action.run(async () => {
              try {
                await deletePenalty(penaltyId, id);
              } catch {
                throw new Error("Couldn't delete the dare. Please try again.");
              }
              queryClient.setQueryData<Penalty[]>(keys.penalties(id), (rows) => rows?.filter((row) => row.id !== penaltyId));
              queryClient.removeQueries({ queryKey: keys.partner(id) });
              void queryClient.invalidateQueries({ queryKey: keys.penalties(id) });
              if (seen) {
                const next = seen.filter((value) => value !== penaltyId);
                setSeen(next);
                void AsyncStorage.setItem(`seen-dares:${id}`, JSON.stringify(next)).catch(() => {});
              }
              setDeletingPenalty(null);
            }, 'Dare deleted permanently.');
          }}
        />
        {action.error ? <T color={colors.danger}>{action.error}</T> : null}
      </Sheet>
      {celebrate ? <Celebrate onDone={() => setCelebrate(false)} /> : null}
    </>
  );
}
