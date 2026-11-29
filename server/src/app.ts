/**
 * The handlers as deployed: one pool and one set of rate limits per server instance.
 * api/waitlist.ts and api/leave.ts (Vercel functions) and the local preview server use these.
 */
import type pg from 'pg';
import { pgStore, poolFromEnv } from './store.js';
import { createHandlers, createLimiter } from './waitlist.js';

const TEN_MINUTES = 10 * 60 * 1000;
let pool: pg.Pool | undefined;

export const handlers = createHandlers({
  // Made on first use, so a missing setting gives the calm error message, not a crash on load.
  store: pgStore({ query: (text, values) => (pool ??= poolFromEnv()).query(text, values) }),
  callers: createLimiter(10, TEN_MINUTES),
  addresses: createLimiter(1, TEN_MINUTES),
});
