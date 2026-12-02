/**
 * AI: c0mpute first through @profullstack/ai-providers, then OpenAI/Anthropic
 * (alternating) when c0mpute fails or times out. House rule.
 *
 * A fresh router per call: the shared one parks c0mpute for 30 s after one
 * dropped job, which would push every following call to a paid provider. The
 * c0mpute timeout is short (C0MPUTE_TIMEOUT_MS, default 90 s) because a person
 * is usually waiting on the review.
 */
import { createAiProviders } from '@profullstack/ai-providers';

export const DEFAULT_MODELS = 'eriktonon/qwen3.8-uncensored:9b,qwen2.5:7b,qwen3:4b';

export function aiConfigured(env = process.env) {
  return env.WEB_CRITIC_OFFLINE !== '1' && env.AI_DISABLED !== '1';
}

export function makeAi(env = process.env) {
  if (!aiConfigured(env)) return null;
  return createAiProviders({
    env: { C0MPUTE_MODELS: DEFAULT_MODELS, ...env },
    c0mpute: {
      timeoutMs: Number(env.C0MPUTE_TIMEOUT_MS || 60_000),
      stallMs: Number(env.C0MPUTE_STALL_MS || 45_000),
    },
    openai: { timeoutMs: 60_000 },
    anthropic: { timeoutMs: 60_000 },
    router: {
      onAttempt: (e) => {
        if (!e.ok) console.error(`ai ${e.feature || ''} ${e.provider} failed after ${e.ms} ms: ${e.kind || ''} ${String(e.error || '').slice(0, 160)}`);
      },
    },
  });
}

/** Which providers are configured (never the keys). */
export function aiStatus(env = process.env) {
  return {
    c0mpute: !!(env.C0MPUTE_API_KEY || env.INFERNET_API_KEY),
    openai: !!env.OPENAI_API_KEY,
    anthropic: !!env.ANTHROPIC_API_KEY,
    models: (env.C0MPUTE_MODELS || DEFAULT_MODELS).split(','),
  };
}
