import { PRICE, requiresPremium } from '../assets/js/premium/catalog.js';
// Amounts are in kopecks. Entitlements are resolved server-side, never from the card payload.
const base = ['templates','gifts','shortLinks','reactions','qr','media','invitations','rsvp','secret','schedule'];
const extra = ['exclusiveTemplates','extraStyles','personalization','animations','extraMedia','premiumInvitations','hideBrand'];
export const plans = Object.freeze({
  FREE: Object.freeze({ amount:0, features:Object.freeze(base) }),
  PREMIUM: Object.freeze({ amount:PRICE, features:Object.freeze([...base,...extra]) }),
});

export function quote(plan) {
  if (!Object.hasOwn(plans,plan)) throw new RangeError('Unknown plan');
  return { plan, amount:plans[plan].amount, currency:'RUB', unit:'gift', checkoutEnabled:false };
}

// Only a server-issued grant can authorize creation. No payment provider is active.
export const creationPlan = (a=[]) => quote(requiresPremium(a) ? 'PREMIUM' : 'FREE');
