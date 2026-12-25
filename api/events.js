import { redis, send, fail, readJson, limited, sameOrigin, tooMany, wrap } from '../lib/server.js';
import { allowed } from '../assets/js/events.js';

export default wrap(async (req,res) => {
  if (req.method !== 'POST') return fail(res,405,'method');
  if (!sameOrigin(req)) return fail(res,403,'forbidden');
  if (process.env.LOVE_ANALYTICS === 'off') return send(res,204);
  const body = await readJson(req,res,160);
  if (!body) return;
  if (Object.keys(body).length !== 2 || !allowed(body.event,body.value)) return fail(res,400,'bad_event');
  if (await limited(req,'events',240)) return tooMany(res);
  const k = 'metrics:' + new Date().toISOString().slice(0,10);
  await redis().multi().hincrby(k,body.event+':'+body.value,1).expire(k,90*86400).exec();
  return send(res,204);
}, 'events');
