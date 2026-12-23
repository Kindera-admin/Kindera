import { describe, it, expect, afterEach, vi } from 'vitest';
import { POST } from '@/app/api/upload/route';
import { uploadFile } from '@/lib/uploadFile';
import { MAX_UPLOAD_BYTES } from '@/lib/uploadLimit';

const file = (bytes, type = 'application/pdf', name = 'a.pdf') => new File([new Uint8Array(bytes)], name, { type });
const reply = (body, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status })));
afterEach(() => vi.unstubAllGlobals());

describe('upload size', () => {
  it('stays under the 4.5 MB the host accepts, form wrapping included', () => {
    expect(MAX_UPLOAD_BYTES).toBeLessThanOrEqual(4.4 * 1000 * 1000);
  });

  it('is refused by the server with the real limit', async () => {
    const body = new FormData();
    body.append('file', file(MAX_UPLOAD_BYTES + 1));
    body.append('folder', 'kindera/ngo-certificates');
    const res = await POST(new Request('https://www.kindera.co/api/upload', { method: 'POST', body }));
    expect(res.status).toBe(413);
    expect((await res.json()).error).toContain('4 MB');
  });
});

describe('uploadFile', () => {
  it('returns the address of the saved file', async () => {
    reply(JSON.stringify({ url: 'https://x/y' }));
    expect(await uploadFile(file(10), 'kindera/documents')).toBe('https://x/y');
    const [address, { body }] = fetch.mock.calls[0];
    expect([address, body.get('folder'), body.get('file').name]).toEqual(['/api/upload', 'kindera/documents', 'a.pdf']);
  });

  it('explains a file that is too big instead of sending it', async () => {
    reply('{}');
    await expect(uploadFile(file(MAX_UPLOAD_BYTES + 1), 'kindera/documents')).rejects.toThrow(/too large.*4 MB/i);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('passes on the server\'s reason, and copes with a reply that is not ours', async () => {
    reply(JSON.stringify({ error: 'Unsupported file type.' }), 415);
    await expect(uploadFile(file(1), 'x')).rejects.toThrow('Unsupported file type.');
    reply('Request Entity Too Large', 413);
    await expect(uploadFile(file(1), 'x')).rejects.toThrow(/too large/i);
    reply('<html>', 502);
    await expect(uploadFile(file(1), 'x')).rejects.toThrow(/upload failed/i);
  });
});
