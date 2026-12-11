import { decode } from 'base64-arraybuffer';
import { supabase } from '../lib/supabase';
import { updateProfile } from './profiles';

const bucket = 'profile-photos';

export async function profilePhotoUrl(path: string) {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
  if (error) throw error;
  return data.signedUrl;
}

export async function uploadProfilePhoto(userId: string, base64: string, oldPath: string | null) {
  if (base64.length * 0.75 > 2_000_000) {
    throw new Error('Choose a smaller photo (under 2 MB).');
  }
  const isJpeg = base64.startsWith('/9j/');
  const isPng = base64.startsWith('iVBORw0KGgo');
  if (!isJpeg && !isPng) throw new Error('Choose a JPEG or PNG photo.');
  const path = `${userId}/${Date.now()}.${isJpeg ? 'jpg' : 'png'}`;
  const { error } = await supabase.storage.from(bucket).upload(path, decode(base64), {
    contentType: isJpeg ? 'image/jpeg' : 'image/png',
    upsert: false,
  });
  if (error) throw error;
  try {
    await updateProfile(userId, { photo_path: path });
  } catch (error) {
    await supabase.storage.from(bucket).remove([path]);
    throw error;
  }
  if (oldPath?.startsWith(`${userId}/`)) {
    void supabase.storage.from(bucket).remove([oldPath]);
  }
}

export async function removeProfilePhoto(userId: string, oldPath: string) {
  await updateProfile(userId, { photo_path: null });
  if (oldPath.startsWith(`${userId}/`)) {
    void supabase.storage.from(bucket).remove([oldPath]);
  }
}
