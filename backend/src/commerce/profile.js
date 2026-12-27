import { profileSchema } from "./catalog.js";
import { cart, invalidate } from "./orders.js";

/**
 * Validates and stores a profile, then repairs any state the new profile
 * invalidates: stale previews, group links and an incompatible cart.
 * Shared by the HTTP API and by Genie's chat commands.
 */
export function applyProfile(u, raw) {
  const profile = profileSchema.parse(raw);
  const hadItems = u.cart.length > 0;
  u.profile = profile;
  invalidate(u);
  delete u.group;
  let cartCleared = false;
  try {
    cart(u);
  } catch {
    u.cart = [];
    cartCleared = hadItems;
  }
  return { profile, cartCleared };
}

/** Merges a partial change into the current profile. */
export const patchProfile = (u, patch) =>
  applyProfile(u, { ...u.profile, ...patch });
