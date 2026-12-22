// Placeholder until session S6. Sweep may enqueue this name (spec §9.4).

export default async function drawGiveaway(input = {}) {
  return { ok: false, reason: 'NOT_IMPLEMENTED', giveawayId: input.giveawayId ?? null };
}
