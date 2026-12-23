// Vercel refuses any request over 4.5 MB before our code sees it, so the app's own limit
// has to sit below that to be able to explain it.
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const TOO_LARGE = 'File is too large. The limit is 4 MB.';
