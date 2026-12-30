function isMediaKey(key) {
  return typeof key === 'string' && key.length <= 240 &&
    /^uploads\/[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(key) &&
    !key.includes('..') && !key.includes('//') && !key.endsWith('/');
}

function mediaUrl(key) {
  return isMediaKey(key) ? `/api/media?key=${encodeURIComponent(key)}` : '';
}

function mediaKeyFromUrl(value) {
  const text = String(value || '').trim();
  if (!text.startsWith('/api/media?')) return '';
  try {
    const url = new URL(text, 'http://local');
    if (url.pathname !== '/api/media' || url.origin !== 'http://local') return '';
    const keys = [...url.searchParams.keys()];
    if (keys.length !== 1 || keys[0] !== 'key') return '';
    const key = url.searchParams.get('key') || '';
    return isMediaKey(key) ? key : '';
  } catch (error) { return ''; }
}

module.exports = { isMediaKey, mediaUrl, mediaKeyFromUrl };
