import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const before = await prisma.authUser.count();
  await prisma.authUser.deleteMany();
  const after = await prisma.authUser.count();
  console.log(JSON.stringify({ before, after }));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
