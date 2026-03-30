import { PrismaClient } from "@prisma/client";

const identifier = process.argv[2];
if (!identifier) {
  console.error("Usage: node scripts/check-registration-state.mjs <email>");
  process.exit(1);
}

const prisma = new PrismaClient();

try {
  const users = await prisma.authUser.count({ where: { identifier } });
  const pending = await prisma.authPendingRegistration.count({ where: { identifier } });
  console.log(JSON.stringify({ identifier, users, pending }));
} finally {
  await prisma.$disconnect();
}
