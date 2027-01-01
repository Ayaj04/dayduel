import { useEffect, useMemo, useState } from 'react';
import { useIsFocused } from 'expo-router';
import { View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useCards, useDareReasonSummaries, usePenalties } from '../../src/hooks/useData';
import { useProfile } from '../../src/hooks/useProfile';
import { useUserId } from '../../src/hooks/useSession';
import { useAction } from '../../src/hooks/useAction';
import {
  addCard,
  completePenalty,
  deleteCard,
  deletePenalty,
  editCard,
  hideSystemCard,
} from '../../src/api/penalties';
import { keys, queryClient } from '../../src/lib/query';
import { prettyDate } from '../../src/lib/dates';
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
import { DareReason } from '../../src/components/DareReason';
import { PartnerDares } from '../../src/components/PartnerDares';
import { CharacterSticker } from '../../src/components/CharacterSticker';
import { hasCharacterAvatar } from '../../src/avatars/catalog';
import { Sheet } from '../../src/components/Sheet';
import { Celebrate } from '../../src/components/Celebrate';
import type { DareCategory, Penalty, PenaltyCard } from '../../src/types/db';
import { useDayDuel2 } from '../../src/hooks/useDayDuel2';
import { respondPersonalDare } from '../../src/api/dayduel2';
export default function Dares() {
  const focused = useIsFocused();
  const [tab, setTab] = useState<'pending' | 'done' | 'pool' | 'partner'>('pending'),
    [create, setCreate] = useState(false),
    [title, setTitle] = useState(''),
    [description, setDescription] = useState(''),
    [category, setCategory] = useState<DareCategory>('fun'),
    [shared, setShared] = useState(true),
    [editing, setEditing] = useState<string | null>(null),
    [poolFilter, setPoolFilter] = useState<'all' | 'mine' | 'partner' | 'system'>('all');
  const [seen, setSeen] = useState<string[] | null>(null),
    [pendingLimit, setPendingLimit] = useState(25),
    [doneLimit, setDoneLimit] = useState(25),
    [reveal, setReveal] = useState<Penalty | null>(null),
    [celebrate, setCelebrate] = useState(false),
    [deleting, setDeleting] = useState<string | null>(null),
    [deletingPenalty, setDeletingPenalty] = useState<Penalty | null>(null);
  const penalties = usePenalties(
      focused && (tab === 'pending' || tab === 'done'),
      tab === 'done' ? 'done' : 'pending',
      tab === 'done' ? doneLimit : pendingLimit,
    ),
    profile = useProfile(),
    cards = useCards(focused && (tab === 'pool' || tab === 'partner')),
    v2 = useDayDuel2({ active: focused && (tab === 'pending' || tab === 'done'), rewards: false }),
    id = useUserId(),
    action = useAction(),
    rotation = useSharedValue(-90);
  const deletingCard = cards.data?.find((card) => card.id === deleting);
  const reasonDates = useMemo(
    () =>
      [
        ...new Set([
          ...(penalties.data ?? [])
            .filter((dare) => dare.assignment_source !== 'partner_extra')
            .map((dare) => dare.source_date),
          ...(v2.windows.data ?? []).map((window) => window.source_date),
          ...(v2.proposals.data ?? []).map((proposal) => proposal.source_date),
        ]),
      ].sort(),
    [penalties.data, v2.windows.data, v2.proposals.data],
  );
  const reasonSummaries = useDareReasonSummaries(
    reasonDates,
    focused && (tab === 'pending' || tab === 'done'),
  );
  const reasonByDate = new Map(
    (reasonSummaries.data ?? []).map((summary) => [summary.summary_date, summary]),
  );
  const reasonLoading = reasonDates.length > 0 && reasonSummaries.isPending;
  const reasonFailed = !!reasonSummaries.error;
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
  const filtered = penalties.data ?? [];
  useEffect(() => {
    if (profile.data && !profile.data.partner_space_enabled && tab === 'partner') setTab('pending');
  }, [profile.data?.partner_space_enabled, tab]);
  return (
    <>
      <Screen>
        <Heading
          title="A little accountability"
          subtitle="Miss a goal. Take a dare. Come back stronger."
        />
        <View style={layout.row}>
          <Button
            label="My Dares"
            variant={tab === 'pending' || tab === 'done' ? 'primary' : 'secondary'}
            style={{ flex: 1 }}
            onPress={() => setTab('pending')}
          />
          {profile.data?.partner_space_enabled ? (
            <Button
              label="Partner Dares"
              variant={tab === 'partner' ? 'primary' : 'secondary'}
              style={{ flex: 1 }}
              onPress={() => setTab('partner')}
            />
          ) : null}
          <Button
            label="Dare Pool"
            variant={tab === 'pool' ? 'primary' : 'secondary'}
            style={{ flex: 1 }}
            onPress={() => setTab('pool')}
          />
        </View>
        {tab !== 'partner' && tab !== 'pool' && hasCharacterAvatar(profile.data?.avatar_emoji) ? (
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
        {tab === 'pool' ? (
          <Button
            label="Create dare"
            icon="plus"
            onPress={() => {
              setTitle('');
              setDescription('');
              setShared(false);
              setEditing(null);
              setCreate(true);
            }}
          />
        ) : null}
        {tab !== 'partner' && tab !== 'pool' ? (
          <Card>
            <T variant="h2">Dare Choice Tokens</T>
            <T color={colors.textMuted}>
              {v2.availableTokens.length} available · up to {v2.rules.data?.token_cap ?? 3} saved
            </T>
            <T variant="caption" color={colors.textMuted}>
              Earn one after an excellent day, then use it to propose a personal dare when your
              partner has an incomplete day.
            </T>
          </Card>
        ) : null}
        {tab !== 'partner' && tab !== 'pool'
          ? v2.proposals.data
              ?.filter((p) => p.recipient_id === id && p.status === 'pending')
              .map((proposal) => (
                <Card key={proposal.id}>
                  <T variant="h2">Your partner proposed a dare</T>
                  <T variant="label">{proposal.title}</T>
                  {proposal.description ? (
                    <T color={colors.textMuted}>{proposal.description}</T>
                  ) : null}
                  <T variant="caption" color={colors.textMuted}>
                    For your incomplete day on {prettyDate(proposal.source_date, 'd MMM yyyy')}. You
                    can decline and the normal assignment window will continue.
                  </T>
                  <DareReason
                    label="WHY IT WAS PROPOSED"
                    sourceDate={proposal.source_date}
                    summary={reasonByDate.get(proposal.source_date)}
                    loading={reasonLoading}
                    failed={reasonFailed}
                  />
                  <Button
                    label="Accept dare"
                    loading={action.busy}
                    onPress={() => {
                      void action.run(async () => {
                        await respondPersonalDare(proposal.id, true);
                        await Promise.all([
                          queryClient.invalidateQueries({ queryKey: keys.proposals(id) }),
                          queryClient.invalidateQueries({ queryKey: keys.penalties(id) }),
                          queryClient.invalidateQueries({ queryKey: keys.windows(id) }),
                        ]);
                      }, 'Personal dare accepted.');
                    }}
                  />
                  <Button
                    label="Decline"
                    variant="secondary"
                    loading={action.busy}
                    onPress={() => {
                      void action.run(async () => {
                        await respondPersonalDare(proposal.id, false);
                        await queryClient.invalidateQueries({ queryKey: keys.proposals(id) });
                      }, 'Proposal declined.');
                    }}
                  />
                </Card>
              ))
          : null}
        {tab !== 'partner' && tab !== 'pool'
          ? v2.windows.data
              ?.filter((w) => w.status === 'awaiting_partner_assignment')
              .map((window) => (
                <Card key={window.source_date}>
                  <T variant="h2">
                    Dare pending for {prettyDate(window.source_date, 'd MMM yyyy')}
                  </T>
                  <T color={colors.textMuted}>
                    Your partner may choose one until{' '}
                    {new Date(window.assignment_deadline).toLocaleString()}. The system will choose
                    after that.
                  </T>
                  <DareReason
                    label="WHY A DARE IS PENDING"
                    sourceDate={window.source_date}
                    summary={reasonByDate.get(window.source_date)}
                    loading={reasonLoading}
                    failed={reasonFailed}
                  />
                </Card>
              ))
          : null}
        {tab === 'pending' || tab === 'done' ? (
          <View style={layout.row}>
            {(['pending', 'done'] as const).map((t) => (
              <Button
                key={t}
                label={t === 'pending' ? 'Pending' : 'Completed'}
                variant={tab === t ? 'primary' : 'secondary'}
                style={{ flex: 1 }}
                onPress={() => setTab(t)}
              />
            ))}
          </View>
        ) : null}
        {tab === 'done' ? (
          <T variant="caption" color={colors.textMuted}>
            Completed dares are permanently deleted after 10 days. Daily cleanup can take up to
            another day.
          </T>
        ) : null}
        {tab === 'partner' ? (
          <PartnerDares
            cards={cards.data}
            cardsLoading={cards.isPending}
            cardsError={!!cards.error}
            retryCards={() => {
              void cards.refetch();
            }}
            active={focused}
          />
        ) : tab !== 'pool' ? (
          penalties.isPending ? (
            <Loading />
          ) : penalties.error ? (
            <ErrorState
              retry={() => {
                void penalties.refetch();
              }}
            />
          ) : filtered.length ? (
            <>
              {filtered.map((p) => (
                <DareCard
                  key={p.id}
                  penalty={p}
                  busy={action.busy}
                  characterSelected={hasCharacterAvatar(profile.data?.avatar_emoji)}
                  avatar={
                    hasCharacterAvatar(profile.data?.avatar_emoji)
                      ? profile.data.avatar_emoji
                      : null
                  }
                  showPartnerAttribution={profile.data?.partner_space_enabled ?? false}
                  reasonSummary={reasonByDate.get(p.source_date)}
                  reasonLoading={reasonLoading}
                  reasonFailed={reasonFailed}
                  complete={() => {
                    void action.run(async () => {
                      await completePenalty(p.id, id);
                      await queryClient.invalidateQueries({ queryKey: keys.penalties(id) });
                      setCelebrate(true);
                      void Haptics.notificationAsync(
                        Haptics.NotificationFeedbackType.Success,
                      ).catch(() => {});
                    }, 'Dare done. Respect!');
                  }}
                  remove={() => setDeletingPenalty(p)}
                />
              ))}
              {filtered.length >= (tab === 'done' ? doneLimit : pendingLimit) ? (
                <Button
                  label="Load more dares"
                  variant="secondary"
                  onPress={() =>
                    tab === 'done'
                      ? setDoneLimit((count) => count + 25)
                      : setPendingLimit((count) => count + 25)
                  }
                />
              ) : null}
            </>
          ) : (
            <EmptyState
              icon={tab === 'done' ? 'check' : 'dares'}
              title={
                tab === 'done' ? 'Your comeback starts here.' : 'No dares. Keep the streak alive!'
              }
              description={
                tab === 'done'
                  ? 'Completed dares will live here.'
                  : 'An incomplete day gives your partner time to choose a playful challenge.'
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
            <View style={layout.wrap}>
              {(['all', 'mine', 'partner', 'system'] as const).map((filter) => (
                <Button
                  key={filter}
                  label={
                    filter === 'all'
                      ? 'All'
                      : filter === 'mine'
                        ? 'My dares'
                        : filter === 'partner'
                          ? 'Partner’s'
                          : 'System'
                  }
                  variant={poolFilter === filter ? 'primary' : 'secondary'}
                  onPress={() => setPoolFilter(filter)}
                />
              ))}
            </View>
            {cards.data
              .filter(
                (c) => profile.data?.partner_space_enabled || c.is_system || c.created_by === id,
              )
              .filter(
                (c) =>
                  poolFilter === 'all' ||
                  (poolFilter === 'mine' && c.created_by === id) ||
                  (poolFilter === 'partner' && !c.is_system && c.created_by !== id) ||
                  (poolFilter === 'system' && c.is_system),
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
                  {!c.is_system ? (
                    <T variant="caption" color={colors.textMuted}>
                      {c.shared_with_partner ? 'Shared with partner' : 'Private card'}
                    </T>
                  ) : null}
                  {c.created_by === id ? (
                    <Button
                      label="Edit"
                      variant="secondary"
                      onPress={() => {
                        setEditing(c.id);
                        setTitle(c.title);
                        setDescription(c.description ?? '');
                        setCategory(c.category);
                        setShared(c.shared_with_partner);
                        setCreate(true);
                      }}
                    />
                  ) : null}
                </Card>
              ))}
          </>
        )}
      </Screen>
      <Sheet
        title={editing ? 'Edit your dare' : 'Add some friendly stakes'}
        visible={create}
        onClose={() => setCreate(false)}
      >
        <Field
          label="Dare title"
          value={title}
          onChangeText={setTitle}
          maxLength={100}
          placeholder={
            profile.data?.partner_space_enabled
              ? 'e.g. Make your partner breakfast'
              : 'e.g. Take a 20-minute walk'
          }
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
        {profile.data?.partner_space_enabled ? (
          <Button
            label={shared ? 'Shared with partner · On' : 'Shared with partner · Off'}
            variant={shared ? 'primary' : 'secondary'}
            onPress={() => setShared(!shared)}
          />
        ) : null}
        <Button
          label={editing ? 'Save dare' : 'Add to the pool'}
          loading={action.busy}
          onPress={() => {
            void action.run(async () => {
              if (editing) await editCard(editing, id, title, description, category, shared);
              else await addCard(id, title, description, category, shared);
              await queryClient.invalidateQueries({ queryKey: keys.cards(id) });
              setCreate(false);
              setEditing(null);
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
              {reveal.assignment_source !== 'partner_extra' ? (
                <DareReason
                  sourceDate={reveal.source_date}
                  summary={reasonByDate.get(reveal.source_date)}
                  loading={reasonLoading}
                  failed={reasonFailed}
                />
              ) : null}
              <Button label="Challenge accepted" onPress={closeReveal} />
            </Card>
          </Animated.View>
        ) : null}
      </Sheet>
      <Sheet
        title={deletingCard?.is_system ? 'Remove predefined dare?' : 'Permanently delete dare?'}
        visible={!!deleting}
        onClose={() => {
          if (!action.busy) setDeleting(null);
        }}
      >
        <T color={colors.textMuted}>
          {deletingCard?.is_system
            ? 'This card will stay out of your pool and future automatic dares. Existing assigned dares stay.'
            : 'This dare will be permanently deleted and cannot be restored. Already assigned dares keep their details.'}
        </T>
        <Button
          label="Cancel"
          variant="secondary"
          disabled={action.busy}
          onPress={() => setDeleting(null)}
        />
        <Button
          label={deletingCard?.is_system ? 'Remove for me' : 'Delete permanently'}
          variant="danger"
          loading={action.busy}
          onPress={() => {
            void action.run(
              async () => {
                if (!deleting || !deletingCard) return;
                try {
                  if (deletingCard.is_system) await hideSystemCard(id, deleting);
                  else await deleteCard(deleting, id);
                } catch {
                  throw new Error("Couldn't delete the dare. Please try again.");
                }
                await queryClient.cancelQueries({ queryKey: keys.cards(id) });
                queryClient.setQueriesData<PenaltyCard[]>({ queryKey: keys.cards(id) }, (rows) =>
                  rows?.filter((row) => row.id !== deleting),
                );
                await queryClient.invalidateQueries({ queryKey: keys.cards(id) });
                setDeleting(null);
              },
              deletingCard?.is_system
                ? 'Dare removed from your pool.'
                : 'Dare deleted permanently.',
            );
          }}
        />
        {action.error ? <T color={colors.danger}>{action.error}</T> : null}
      </Sheet>
      <Sheet
        title="Permanently delete dare?"
        visible={!!deletingPenalty}
        onClose={() => {
          if (!action.busy) setDeletingPenalty(null);
        }}
      >
        <T color={colors.textMuted}>
          This dare will be permanently deleted and cannot be restored.
        </T>
        <Button
          label="Cancel"
          variant="secondary"
          disabled={action.busy}
          onPress={() => setDeletingPenalty(null)}
        />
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
              await queryClient.cancelQueries({ queryKey: keys.penalties(id) });
              queryClient.setQueriesData<Penalty[]>({ queryKey: keys.penalties(id) }, (rows) =>
                rows?.filter((row) => row.id !== penaltyId),
              );
              await queryClient.cancelQueries({ queryKey: keys.partner(id) });
              queryClient.removeQueries({ queryKey: keys.partner(id) });
              await Promise.all([
                queryClient.invalidateQueries({ queryKey: keys.penalties(id) }),
                queryClient.invalidateQueries({ queryKey: ['pending-penalty-count', id] }),
              ]);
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
