// Base64 encoding adds about 33%. Keep the JSON request below Vercel's
// default 4.5 MB function request-body limit while allowing larger images.
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const MAX_MEDIA_REQUEST_BYTES = 4 * 1024 * 1024 + 64 * 1024;
const MAX_IMAGE_LABEL = '3 MB';

module.exports = { MAX_IMAGE_BYTES, MAX_MEDIA_REQUEST_BYTES, MAX_IMAGE_LABEL };
