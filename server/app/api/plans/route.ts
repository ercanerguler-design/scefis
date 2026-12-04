import { PLANS } from '@/lib/plans';

export const runtime = 'nodejs';

export function GET() {
  return Response.json({ plans: PLANS, launch_free: true });
}
