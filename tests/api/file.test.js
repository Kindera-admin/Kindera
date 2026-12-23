import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { GET } from '@/app/api/file/route';
import { fileHref } from '@/lib/storedFile';
import { actAs } from '../helpers/auth.js';
import { makeUser } from '../helpers/factories.js';

const RAW = 'https://res.cloudinary.com/kindera-test/raw/upload/v1/kindera/documents/abc123';
const PDF = Buffer.from('%PDF-1.7 the certificate');
const open = (params) => GET(new Request(`https://www.kindera.co/api/file?${new URLSearchParams(params)}`));
const stored = (bytes, init) => vi.stubGlobal('fetch', vi.fn(async () => new Response(bytes, init)));

describe('opening an uploaded document', () => {
  beforeEach(async () => {
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'kindera-test');
    // How the storage really serves them: no type, and a random name to download under.
    stored(PDF, { headers: { 'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename="abc123"' } });
    await actAs(await makeUser('ngo'));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('shows a PDF in the browser under its own name, unchanged', async () => {
    const res = await open({ url: RAW, name: '80G Certificate 2026' });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('content-disposition')).toMatch(/^inline; filename="80G Certificate 2026\.pdf"/);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(Buffer.from(await res.arrayBuffer()).equals(PDF)).toBe(true);
  });

  it('works when the first bytes arrive in small pieces', async () => {
    const pieces = [...PDF].map((b) => Uint8Array.of(b));
    stored(new ReadableStream({ pull(c) { const p = pieces.shift(); if (p) c.enqueue(p); else c.close(); } }));
    const res = await open({ url: RAW });
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(Buffer.from(await res.arrayBuffer()).equals(PDF)).toBe(true);
  });

  it('downloads a Word file with a name Word can open', async () => {
    stored(Buffer.from('PK\x03\x04 word', 'latin1'));
    const docx = await open({ url: RAW, name: 'plan.docx' });
    expect(docx.headers.get('content-type')).toContain('wordprocessingml');
    expect(docx.headers.get('content-disposition')).toMatch(/^attachment; filename="plan\.docx"/);
    stored(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]));
    expect((await open({ url: RAW, name: 'old plan' })).headers.get('content-disposition')).toContain('"old plan.doc"');
  });

  it('keeps names in other scripts and cannot be tricked by one', async () => {
    const value = (await open({ url: RAW, name: 'प्रमाण"\r\nX-Bad: 1' })).headers.get('content-disposition');
    expect(value).not.toMatch(/[\r\n]/);
    expect(value).toContain(`filename*=UTF-8''${encodeURIComponent('प्रमाण')}`);
  });

  it('never shows an unknown file inside the site', async () => {
    stored('<script>alert(1)</script>');
    const res = await open({ url: RAW });
    expect(res.headers.get('content-type')).toBe('application/octet-stream');
    expect(res.headers.get('content-disposition')).toMatch(/^attachment/);
  });

  it('needs a login', async () => {
    await actAs(null);
    expect((await open({ url: RAW })).status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('fetches only Kindera files from our own storage', async () => {
    for (const url of ['', 'nonsense', 'http://169.254.169.254/latest', RAW.replace('kindera-test', 'someone-else'), RAW.replace('https', 'http'),
      RAW.replace('kindera/documents', 'other'), RAW.replace('res.cloudinary.com', 'res.cloudinary.com.evil.test'), `https://a@evil.test/${RAW}`,
      RAW.replace('abc123', '../../../../../someone-else/raw/upload/v1/kindera/x')]) {
      expect((await open({ url })).status, url).toBe(404);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('says so when the file is gone', async () => {
    stored('gone', { status: 404 });
    expect((await open({ url: RAW })).status).toBe(404);
  });
});

describe('fileHref', () => {
  it('sends stored documents through the site and leaves everything else alone', () => {
    expect(fileHref(RAW, '12A & more')).toBe(`/api/file?${new URLSearchParams({ url: RAW, name: '12A & more' })}`);
    const image = 'https://res.cloudinary.com/kindera-test/image/upload/v1/kindera/documents/a.png';
    for (const url of [image, '/gallery/a.jpg', '', null, undefined]) expect(fileHref(url, 'x')).toBe(url);
  });
});
