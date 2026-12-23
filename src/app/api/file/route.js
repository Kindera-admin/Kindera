import { getCurrentUser } from '@/lib/auth';

const KINDS = [
  { ext: 'pdf', type: 'application/pdf', starts: '%PDF', show: 'inline' },
  { ext: 'docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', starts: 'PK\x03\x04', show: 'attachment' },
  { ext: 'doc', type: 'application/msword', starts: '\xD0\xCF\x11\xE0', show: 'attachment' },
];
const UNKNOWN = { ext: '', type: 'application/octet-stream', show: 'attachment' };

// Only our own uploads: this route must never fetch an address someone else chose.
function ownFile(value) {
  let url;
  try { url = new URL(value); } catch { return null; }
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  const ours = cloud && url.origin === 'https://res.cloudinary.com' && !url.username && !url.search
    && url.pathname.startsWith(`/${cloud}/raw/upload/`)
    && /^\/[^/]+\/raw\/upload\/(v\d+\/)?kindera\/[\w./-]+$/.test(url.pathname);
  return ours ? url.href : null;
}

function disposition({ ext, show }, wanted) {
  const base = String(wanted || '').split(/[\r\n"]/)[0].replace(/[\\/:*?<>|\x00-\x1f]/g, ' ').trim().slice(0, 100) || 'document';
  const name = !ext || base.toLowerCase().endsWith(`.${ext}`) ? base : `${base}.${ext}`;
  const plain = name.replace(/[^\x20-\x7e]/g, '_');
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${show}; filename="${plain}"; filename*=UTF-8''${encoded}`;
}

// Opens an uploaded PDF or Word file. They are stored without a type, so the first bytes
// decide what the browser is told. See fileHref in lib/storedFile.js.
export async function GET(request) {
  if (!(await getCurrentUser())) return new Response('Please log in to open this file.', { status: 401 });

  const { searchParams } = new URL(request.url);
  const source = ownFile(searchParams.get('url'));
  if (!source) return new Response('File not found.', { status: 404 });

  let stored;
  try {
    stored = await fetch(source, { cache: 'no-store', redirect: 'error' });
  } catch (error) {
    console.error('Could not reach file storage:', error);
    return new Response('The file could not be opened. Please try again.', { status: 502 });
  }
  if (!stored.ok || !stored.body) return new Response('File not found.', { status: 404 });

  // Sent on as it arrives: a whole file held here could pass the host's response limit.
  const reader = stored.body.getReader();
  let head = Buffer.alloc(0);
  let ended = false;
  while (head.length < 4 && !ended) {
    const { done, value } = await reader.read();
    if (done) ended = true;
    else head = Buffer.concat([head, value]);
  }
  const start = head.subarray(0, 4).toString('latin1');
  const kind = KINDS.find((k) => k.starts === start) || UNKNOWN;

  const body = new ReadableStream({
    start(controller) {
      if (head.length) controller.enqueue(new Uint8Array(head));
      if (ended) controller.close();
    },
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) controller.close();
      else controller.enqueue(value);
    },
    cancel: (reason) => reader.cancel(reason),
  });

  return new Response(body, {
    headers: {
      'Content-Type': kind.type,
      'Content-Disposition': disposition(kind, searchParams.get('name')),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=3600',
    },
  });
}
