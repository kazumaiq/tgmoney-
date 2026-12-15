import type { Prisma, User } from '@prisma/client';
import type { FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from './prisma.js';

type Tx = Prisma.TransactionClient;
// Lock raids before their participants. Ordered player locks also cover rewards
// from simultaneous raids in which the same group of friends participates.
export function action(
  handler: (
    request: FastifyRequest,
    reply: FastifyReply,
    db: Tx,
    user: User,
    after: (job: () => Promise<void>) => void,
  ) => Promise<unknown>,
) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const jobs: Array<() => Promise<void>> = [];
    const result = await prisma.$transaction(
      async (db) => {
        const id = request.currentUser.id;
        const route = request.routeOptions.url || '';
        const params = request.params as { raidId?: string };
        const body = request.body as { startParam?: unknown; inviteCode?: unknown } | undefined;
        if (route.startsWith('/api/clans/')) await db.$executeRaw`SELECT pg_advisory_xact_lock(72501)`;
        if (params.raidId || (route.endsWith('/join') && route.startsWith('/api/raids/'))) {
          const raw = body?.inviteCode || body?.startParam;
          const code = (typeof raw === 'string' ? raw : '').trim().replace(/^raid_/, '');
          const rows = await db.$queryRaw<
            { id: string }[]
          >`SELECT id FROM "ActiveRaid" WHERE id=${params.raidId ?? ''} OR "inviteCode"=${params.raidId ? '' : code} FOR UPDATE`;
          if (rows.length)
            await db.$queryRaw`SELECT id FROM "User" WHERE id=${id} OR id IN (SELECT "userId" FROM "RaidParticipant" WHERE "raidId"=${rows[0].id}) ORDER BY id FOR UPDATE`;
        }
        await db.$queryRaw`SELECT id FROM "User" WHERE id=${id} FOR UPDATE`;
        const user = await db.user.findUniqueOrThrow({ where: { id } });
        return handler(request, reply, db, user, (job) => jobs.push(job));
      },
      { maxWait: 10000, timeout: 10000 },
    );
    for (const job of jobs) void job().catch((error) => request.log.warn(error));
    return result;
  };
}
