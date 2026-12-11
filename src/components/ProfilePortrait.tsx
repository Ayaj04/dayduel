import { Image, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { Profile } from '../types/db';
import { profilePhotoUrl } from '../api/profilePhotos';
import { hasCharacterAvatar } from '../avatars/catalog';
import { CharacterSticker } from './CharacterSticker';
import { Icon } from './Icon';
import { colors } from '../theme/tokens';

export function ProfilePortrait({
  profile,
  size = 64,
}: {
  profile: Pick<Profile, 'photo_path' | 'avatar_emoji'>;
  size?: number;
}) {
  const path = profile.photo_path;
  const photo = useQuery({
    queryKey: ['profile-photo', path],
    queryFn: () => profilePhotoUrl(path!),
    enabled: !!path,
    staleTime: 50 * 60_000,
    refetchInterval: 50 * 60_000,
  });
  if (photo.data) {
    return (
      <Image
        source={{ uri: photo.data }}
        accessibilityLabel="Profile photo"
        style={{ width: size, height: size, borderRadius: size / 2 }}
      />
    );
  }
  if (hasCharacterAvatar(profile.avatar_emoji))
    return <CharacterSticker pose="portrait" size={size} avatar={profile.avatar_emoji} />;
  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surface,
        borderRadius: size / 2,
      }}
    >
      <Icon name="today" color={colors.primaryLight} size={size * 0.55} />
    </View>
  );
}
