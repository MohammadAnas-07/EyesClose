// Vercel function: POST /api/leave, from the plain form on /leave. Other methods get 405 from Vercel.
import { handlers } from '../server/src/app.js';

export const POST = (request: Request) => handlers.leave(request);
