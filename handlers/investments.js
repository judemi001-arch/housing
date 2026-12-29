const { randomUUID } = require('node:crypto');
const { sendJson, readJson, requireMethod, originAllowed, handleError, HttpError } = require('../api/_lib/http');
const { requireUser } = require('../api/_lib/auth');
const { loadPublicConfig } = require('../api/_lib/config');

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'POST')) return;
  try {
    if (!originAllowed(req)) throw new HttpError(403, 'Request origin is not allowed.', 'origin_not_allowed');
    const context = await requireUser(req, res);
    if (!context) return;
    const body = await readJson(req, 16 * 1024);
    const offeringId = String(body.offeringId || '').trim();
    const amount = Number(body.amount);
    const config = await loadPublicConfig();
    const offering = (config.offerings || []).find(item => String(item.id || item.name) === offeringId);
    if (!offering) throw new HttpError(400, 'Choose a valid offering.', 'invalid_offering');
    const minimum = Math.max(1000, Number(offering.minimum) || 1000);
    if (!Number.isSafeInteger(amount) || amount < minimum || amount > 100000000) {
      throw new HttpError(400, `Enter an amount between ${minimum.toLocaleString('en-US')} and 100,000,000 USD.`, 'invalid_amount');
    }
    const investment = { id: `inv_${randomUUID()}`, userId: context.session.user_id, offeringId: String(offering.id || offering.name), offeringName: offering.name, amount };
    await context.database.createInvestment(investment);
    sendJson(res, 201, { investment: { id: investment.id, offeringId: investment.offeringId, offeringName: investment.offeringName, amount: investment.amount, status: 'requested' } });
  } catch (error) { handleError(res, error); }
};
