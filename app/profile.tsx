import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useProfile } from '../src/hooks/useProfile';
import { useSession, useUserId } from '../src/hooks/useSession';
import { useAction } from '../src/hooks/useAction';
import { updateProfile } from '../src/api/profiles';
import { removeProfilePhoto, uploadProfilePhoto } from '../src/api/profilePhotos';
import { profileSchema } from '../src/lib/validation';
import { keys, queryClient } from '../src/lib/query';
import { ProfilePortrait } from '../src/components/ProfilePortrait';
import { toast } from '../src/components/Toast';
import { Button } from '../src/components/Button';
import { Card, ErrorState, Field, Heading, Loading, Screen, T, layout } from '../src/components/ui';
import { colors } from '../src/theme/tokens';

export default function ProfileScreen() {
  const profile = useProfile();
  const { session } = useSession();
  const id = useUserId();
  const action = useAction();
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  useEffect(() => {
    if (!profile.data) return;
    setUsername(profile.data.username);
    setName(profile.data.display_name);
    setBio(profile.data.bio ?? '');
  }, [profile.data?.username, profile.data?.display_name, profile.data?.bio]);
  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.profile(id) });
  return (
    <Screen>
      <Heading title="Your profile" subtitle="Your name, photo and character." back />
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
          <Card>
            <View style={[layout.row, { alignItems: 'center' }]}>
              <ProfilePortrait profile={profile.data} size={100} />
              <View style={{ flex: 1, gap: 5 }}>
                <T variant="h2">{profile.data.display_name}</T>
                <T color={colors.textMuted}>@{profile.data.username}</T>
              </View>
            </View>
            <Button
              label={profile.data.photo_path ? 'Change profile photo' : 'Add profile photo'}
              variant="secondary"
              loading={action.busy}
              onPress={() => {
                void action.run(async () => {
                  const result = await ImagePicker.launchImageLibraryAsync({
                    mediaTypes: ['images'],
                    allowsEditing: true,
                    aspect: [1, 1],
                    quality: 0.65,
                    base64: true,
                  });
                  if (result.canceled) return;
                  const image = result.assets[0];
                  if (!image?.base64)
                    throw new Error('Could not read that photo. Try another image.');
                  await uploadProfilePhoto(id, image.base64, profile.data!.photo_path);
                  await refresh();
                  toast('Profile photo updated.');
                });
              }}
            />
            {profile.data.photo_path ? (
              <Button
                label="Remove profile photo"
                variant="ghost"
                loading={action.busy}
                onPress={() => {
                  void action.run(async () => {
                    await removeProfilePhoto(id, profile.data!.photo_path!);
                    await refresh();
                  }, 'Profile photo removed.');
                }}
              />
            ) : null}
            <T variant="caption" color={colors.textMuted}>
              Your character still reacts to goals and dares when you use a profile photo.
            </T>
          </Card>
          <Card>
            <Field
              label="Username"
              value={username}
              maxLength={20}
              autoCapitalize="none"
              onChangeText={(value) => setUsername(value.toLowerCase().replace(/\s/g, ''))}
            />
            <Field label="Display name" value={name} maxLength={40} onChangeText={setName} />
            <Field
              label="About you"
              value={bio}
              maxLength={200}
              multiline
              placeholder="A little about your goals, interests or routine"
              onChangeText={setBio}
            />
            <T variant="caption" color={colors.textMuted}>
              {bio.length}/200
            </T>
            <Field label="Email" value={session?.user.email ?? ''} editable={false} />
            <T variant="caption" color={colors.textMuted}>
              Your sign-in email is managed by your account.
            </T>
            <Button
              label="Save profile"
              loading={action.busy}
              onPress={() => {
                void action.run(async () => {
                  const valid = profileSchema.parse({ username, display_name: name });
                  try {
                    await updateProfile(id, {
                      username: valid.username,
                      display_name: valid.display_name,
                      bio: bio.trim(),
                    });
                  } catch (error) {
                    if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
                      throw new Error('That username is taken. Try another one.');
                    }
                    throw error;
                  }
                  await refresh();
                }, 'Profile updated.');
              }}
            />
          </Card>
          <Card>
            <T variant="h2">Your character</T>
            <T color={colors.textMuted}>Choose the avatar that reacts throughout DayDuel.</T>
            <Button
              label="Choose or view character"
              variant="secondary"
              onPress={() => router.push('/character')}
            />
          </Card>
          {action.error ? <T color={colors.danger}>{action.error}</T> : null}
        </>
      )}
    </Screen>
  );
}
