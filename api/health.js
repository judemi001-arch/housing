const { sendJson, requireMethod, handleError } = require('./_lib/http');
const { getDatabase } = require('./_lib/database');

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'GET')) return;
  try {
    const database = await getDatabase();
    sendJson(res, 200, { ok: true, database: database ? database.dialect : 'unconfigured' });
  } catch (error) { handleError(res, error); }
};
