import { handle } from '@/lib/http';
import { meDto, requireAuth } from '@/lib/auth';

export const runtime = 'nodejs';

export const GET = handle(async (req: Request) => Response.json(meDto(await requireAuth(req))));
