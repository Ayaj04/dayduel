import { View } from 'react-native';
import { SOUTH_ASIAN_AVATAR_2, type AvatarId } from '../avatars/catalog';
import { Button } from './Button';
import { CharacterFigure, CharacterSticker } from './CharacterSticker';
import { Card, T, layout } from './ui';
import { colors } from '../theme/tokens';

export function CharacterChoiceCard({
  avatar,
  selected,
  onSelect,
}: {
  avatar: AvatarId;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const second = avatar === SOUTH_ASIAN_AVATAR_2;
  return (
    <Card style={selected ? { borderColor: colors.success } : undefined}>
      <T variant="h2">{second ? 'Avatar 2' : 'Avatar 1'}</T>
      <T color={colors.textMuted}>
        {second
          ? 'A new character with playful reactions for your goals, breaks, dares and wins.'
          : 'Reactions for study, fitness, dares, streaks and the weekly duel.'}
      </T>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <CharacterFigure height={190} avatar={avatar} />
        <View style={layout.row}>
          <CharacterSticker pose="studying" size={62} avatar={avatar} />
          <CharacterSticker pose="goalDone" size={62} avatar={avatar} />
          <CharacterSticker pose="gaming" size={62} avatar={avatar} />
          <CharacterSticker pose="streak" size={62} avatar={avatar} />
        </View>
      </View>
      <Button
        label={selected ? 'Character selected' : 'Select this character'}
        variant={selected ? 'secondary' : 'primary'}
        disabled={selected}
        onPress={() => onSelect(avatar)}
      />
    </Card>
  );
}
