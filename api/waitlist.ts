// Vercel function: POST /api/waitlist. Other methods get 405 from Vercel.
import { handlers } from '../server/src/app.js';

export const POST = (request: Request) => handlers.join(request);
