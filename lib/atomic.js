// Each operation validates before writing. All keys belong to the same Upstash database.
export const CREATE = `-- love-create
local id, data, digest, ts, kind, replay = unpack(ARGV)
local previous = redis.call('GET',KEYS[1])
if previous then
  if replay=='1' and redis.call('GET','ck:'..previous)==digest and redis.call('GET','c:'..previous)==data then return previous end
  return 'duplicate'
end
if redis.call('EXISTS',KEYS[2])==1 then return 'collision' end
for i=7,#KEYS,2 do
  if redis.call('EXISTS',KEYS[i])==0 or redis.call('EXISTS',KEYS[i+1])==1 then return KEYS[i] end
end
local useGrant = ARGV[7]=='PREMIUM' and ARGV[8]~='admin'
if useGrant and redis.call('GET',KEYS[6])~='1' then return 'premium_required' end
redis.call('SET',KEYS[2],data)
redis.call('SET',KEYS[3],digest)
redis.call('HSET',KEYS[4],'ts',ts,'k',kind,'v',5,'plan',ARGV[7])
redis.call('ZADD',KEYS[5],ts,id)
redis.call('ZREMRANGEBYRANK',KEYS[5],0,-1001)
for i=7,#KEYS,2 do
  redis.call('SET',KEYS[i+1],id)
  redis.call('PERSIST',KEYS[i])
end
redis.call('SET',KEYS[1],id,'EX',600)
if useGrant then redis.call('DEL',KEYS[6]) end
return id`;

export const COUNT = `-- love-count
if redis.call('EXISTS',KEYS[1])==0 or redis.call('EXISTS',KEYS[2])==1 then return 0 end
if redis.call('SADD',KEYS[3],ARGV[1])==1 then redis.call('HINCRBY',KEYS[4],ARGV[2],1) end
return 1`;

export const RSVP = `-- love-rsvp
if redis.call('EXISTS',KEYS[1])==0 or redis.call('EXISTS',KEYS[2])==1 then return 0 end
local old = redis.call('HGET',KEYS[3],ARGV[1])
if (old or '')~=ARGV[2] then return 0 end
if not old and redis.call('HLEN',KEYS[3])>=tonumber(ARGV[4]) then return -1 end
redis.call('HSET',KEYS[3],ARGV[1],ARGV[3])
return 1`;
