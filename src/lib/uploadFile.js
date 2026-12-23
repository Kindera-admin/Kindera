import { MAX_UPLOAD_BYTES, TOO_LARGE } from '@/lib/uploadLimit';

const LONGEST_SIDE = 2400;

// Phone photos are often larger than the limit, so they are made smaller here first.
// Returns the file as it was when this browser cannot read or redraw it.
async function shrinkPhoto(file) {
  try {
    const picture = await createImageBitmap(file);
    const scale = Math.min(1, LONGEST_SIDE / Math.max(picture.width, picture.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    const draw = canvas.getContext('2d');
    draw.fillStyle = '#fff'; // JPEG has no transparency; without this it turns black
    draw.fillRect(0, 0, canvas.width, canvas.height);
    draw.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.88));
    return blob ? new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
}

// Browser side: send a file to /api/upload and get its address back. Throws an Error
// whose message can be shown to the person.
export async function uploadFile(file, folder) {
  const oversizedPhoto = file.size > MAX_UPLOAD_BYTES && file.type.startsWith('image/');
  const sent = oversizedPhoto ? await shrinkPhoto(file) : file;
  if (sent.size > MAX_UPLOAD_BYTES) throw new Error(TOO_LARGE);

  const body = new FormData();
  body.append('file', sent);
  body.append('folder', folder);
  const res = await fetch('/api/upload', { method: 'POST', body });
  const data = await res.json().catch(() => ({}));
  if (res.ok && data.url) return data.url;
  throw new Error(data.error || (res.status === 413 ? TOO_LARGE : 'Upload failed. Please try again.'));
}
