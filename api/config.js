const { sendJson, requireMethod, handleError } = require('./_lib/http');
const { loadPublicConfig } = require('./_lib/config');

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'GET')) return;
  try {
    const config = await loadPublicConfig();
    sendJson(res, 200, config);
  } catch (error) { handleError(res, error); }
};
