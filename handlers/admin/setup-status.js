const { sendJson, requireMethod, handleError, HttpError } = require('../../api/_lib/http');
const { getDatabase } = require('../../api/_lib/database');

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'GET')) return;
  try {
    const database = await getDatabase();
    if (!database) throw new HttpError(503, 'Site storage is not configured.', 'storage_unavailable');
    sendJson(res, 200, await database.getSetupStatus());
  } catch (error) { handleError(res, error); }
};
