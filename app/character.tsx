import { useProfile } from '../src/hooks/useProfile';
import { useUserId } from '../src/hooks/useSession';
import { useAction } from '../src/hooks/useAction';
import { updateProfile } from '../src/api/profiles';
import { keys, queryClient } from '../src/lib/query';
import { avatarChoices, hasCharacterAvatar } from '../src/avatars/catalog';
import { CharacterChoiceCard } from '../src/components/CharacterChoiceCard';
import { Screen, Heading, T, Loading, ErrorState } from '../src/components/ui';
import { Button } from '../src/components/Button';
import { colors } from '../src/theme/tokens';

export default function CharacterScreen() {
  const profile = useProfile();
  const id = useUserId();
  const action = useAction();
  const selected = hasCharacterAvatar(profile.data?.avatar_emoji)
    ? profile.data.avatar_emoji
    : null;
  const choose = (avatar_emoji: string) =>
    action.run(
      async () => {
        await updateProfile(id, { avatar_emoji });
        await queryClient.invalidateQueries({ queryKey: keys.profile(id) });
      },
      avatar_emoji === 'default' ? 'Character removed.' : 'Character selected.',
    );
  return (
    <Screen>
      <Heading title="Your character" subtitle="Choose the character who joins your day." back />
      {profile.isPending ? (
        <Loading />
      ) : profile.error || !profile.data ? (
        <ErrorState
          retry={() => {
            void profile.refetch();
          }}
        />
      ) : (
        <>
          {avatarChoices.map((choice) => (
            <CharacterChoiceCard
              key={choice}
              avatar={choice}
              selected={selected === choice}
              onSelect={() => {
                void choose(choice);
              }}
            />
          ))}
          {selected ? (
            <Button
              label="Remove character"
              variant="ghost"
              onPress={() => {
                void choose('default');
              }}
            />
          ) : null}
          {action.error ? <T color={colors.danger}>{action.error}</T> : null}
        </>
      )}
    </Screen>
  );
}
