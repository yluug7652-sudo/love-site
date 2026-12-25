// Проверка после деплоя: открой /api/health. storage: ok | down | not_configured.
import { redis, send, wrap } from '../lib/server.js';

export default wrap(async (req, res) => {
  let storage = 'ok';
  try { await redis().ping(); } catch (e) { storage = e && e.message === 'NO_STORAGE' ? 'not_configured' : 'down'; }
  return send(res, storage === 'ok' ? 200 : 503, { ok: storage === 'ok', storage, admin: (process.env.ADMIN_TOKEN || '').length >= 12, version: '5.1.0' });
}, 'health');
