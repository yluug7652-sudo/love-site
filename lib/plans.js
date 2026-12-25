// Amounts are in kopecks. Entitlements are resolved server-side, never from the card payload.
const base = ['templates','gifts','shortLinks','reactions','qr','media','invitations','rsvp','secret','schedule'];
const extra = ['exclusiveTemplates','extraStyles','personalization','animations','extraMedia','premiumInvitations'];
export const plans = Object.freeze({
  FREE: Object.freeze({ amount:0, features:Object.freeze(base) }),
  PREMIUM: Object.freeze({ amount:14900, features:Object.freeze([...base,...extra]) }),
});

export function quote(plan) {
  if (!Object.hasOwn(plans,plan)) throw new RangeError('Unknown plan');
  return { plan, amount:plans[plan].amount, currency:'RUB', unit:'gift', checkoutEnabled:false };
}

// No checkout endpoint. A future provider must verify payment, price, currency and gift binding
// before a server-side entitlement is granted. Current creations always receive FREE.
export const creationPlan = () => quote('FREE');
