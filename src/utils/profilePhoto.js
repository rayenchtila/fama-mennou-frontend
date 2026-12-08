// Changing a profile picture: check the file, upload it, SAVE it on the account, and say honestly which step failed.
//
// Every profile screen used to do this by hand, and none of them looked at the answer of the save: updateUser()
// REPORTS a refusal ({ error }) instead of throwing, so `await updateUser(...)` / `.catch(() => {})` let a refused
// save pass — the new picture stayed on screen, the toast said nothing, and the next refresh brought the old one back.
import { uploadImage } from './upload';
import { profileSaveError } from './profileErrors';

export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;     // the same 10 MB the uploader documents

function fail(code, result) {
  const err = new Error(code);
  err.code = code;
  err.result = result;
  return err;
}

// Resolves with the saved picture's URL, or throws an Error whose `code` is one of
// 'photoType' | 'photoSize' | 'photoUpload' | 'saveFailed' (then `result` is what updateUser answered).
export async function saveProfilePhoto({ file, email, updateUser, folder = 'famamennou/profiles' }) {
  if (!file || !String(file.type || '').startsWith('image/')) throw fail('photoType');
  if (file.size > PHOTO_MAX_BYTES) throw fail('photoSize');
  let url;
  try {
    const up = await uploadImage(file, folder);
    url = up && up.secure_url;
  } catch { throw fail('photoUpload'); }
  if (!url) throw fail('photoUpload');
  const res = await updateUser(email, { photo: url });
  if (res && res.error) throw fail('saveFailed', res);
  return url;
}

// The sentence to show for such an error, in the visitor's language.
export function photoErrorText(err, t) {
  switch (err && err.code) {
    case 'photoType': return t('profile.err_photo_type');
    case 'photoSize': return t('profile.err_photo_size');
    case 'saveFailed': return profileSaveError(err.result, t);
    default: return t('profile.err_photo_upload');
  }
}
