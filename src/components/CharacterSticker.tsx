import { Image, View, type ViewStyle } from 'react-native';
import { SOUTH_ASIAN_AVATAR_2, stickers, type AvatarId, type StickerPose } from '../avatars/catalog';
import { firstAssets } from '../avatars/firstAssets';
import { secondPoseFor, secondStickers, type SecondPose } from '../avatars/second';
import { secondAssets } from '../avatars/secondAssets';

const figure = require('../../assets/avatars/south-asian-kurta.png');

export function CharacterSticker({
  pose,
  size = 64,
  style,
  avatar,
}: {
  pose: StickerPose | SecondPose;
  size?: number;
  style?: ViewStyle;
  avatar?: AvatarId | null;
}) {
  if (avatar === SOUTH_ASIAN_AVATAR_2) {
    const key = pose in secondStickers ? (pose as SecondPose) : secondPoseFor[pose as StickerPose];
    const sticker = secondStickers[key];
    return (
      <View
        accessibilityRole="image"
        accessibilityLabel={sticker.label}
        style={[{ width: size, height: size }, style]}
      >
        <Image source={secondAssets[key]} resizeMode="contain" style={{ width: '100%', height: '100%' }} />
      </View>
    );
  }
  const firstPose = pose in firstAssets ? (pose as StickerPose) : 'happy';
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={stickers[firstPose].label}
      style={[{ width: size, height: size }, style]}
    >
      <Image source={firstAssets[firstPose]} resizeMode="contain" style={{ width: '100%', height: '100%' }} />
    </View>
  );
}

export function CharacterFigure({
  height = 180,
  avatar,
}: {
  height?: number;
  avatar?: AvatarId;
}) {
  if (avatar === SOUTH_ASIAN_AVATAR_2) {
    const width = (height * 232) / 1005;
    return (
      <Image
        source={secondAssets.fullFigure}
        resizeMode="contain"
        accessibilityRole="image"
        accessibilityLabel="Second DayDuel character"
        style={{ width, height }}
      />
    );
  }
  // The supplied PNG has transparent margins. Cropping them here keeps the
  // original art intact while making the character large enough to see.
  const scale = height / 1402;
  return (
    <View
      accessibilityLabel="South Asian cartoon character in a black kurta"
      accessibilityRole="image"
      style={{ width: 520 * scale, height, overflow: 'hidden' }}
    >
      <Image
        source={figure}
        resizeMode="stretch"
        style={{
          position: 'absolute',
          width: 1122 * scale,
          height,
          left: -310 * scale,
          top: 0,
        }}
      />
    </View>
  );
}
