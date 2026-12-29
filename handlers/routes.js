module.exports = {
  '/api/config': require('./config'),
  '/api/health': require('./health'),
  '/api/inquiries': require('./inquiries'),
  '/api/investments': require('./investments'),
  '/api/profile': require('./profile'),
  '/api/dashboard': require('./dashboard'),
  '/api/auth/register': require('./auth/register'),
  '/api/auth/login': require('./auth/login'),
  '/api/auth/logout': require('./auth/logout'),
  '/api/auth/session': require('./auth/session'),
  '/api/admin/login': require('./admin/login'),
  '/api/admin/setup': require('./admin/setup'),
  '/api/admin/setup-status': require('./admin/setup-status'),
  '/api/admin/logout': require('./admin/logout'),
  '/api/admin/session': require('./admin/session'),
  '/api/admin/config': require('./admin/config'),
  '/api/admin/inquiries': require('./admin/inquiries')
};
