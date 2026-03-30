import { PrismaClient } from "@prisma/client";

const identifier = process.argv[2];
if (!identifier) {
  console.error("Usage: node scripts/print-user-metadata.mjs <email>");
  process.exit(1);
}

const prisma = new PrismaClient();

try {
  const user = await prisma.authUser.findUnique({ where: { identifier } });
  console.log(user ? user.metadata : "null");
} finally {
  await prisma.$disconnect();
}
