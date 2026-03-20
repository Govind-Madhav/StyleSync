import { config } from "./config.js";
import { prisma } from "./lib/prisma.js";
import { runWorkerTick } from "./services/queueWorker.js";

async function bootstrap() {
  console.log(`StyleSync worker ${config.workerName} started`);

  await runWorkerTick();

  const interval = setInterval(() => {
    void runWorkerTick();
  }, config.workerPollMs);

  return interval;
}

async function shutdown(interval, exitCode) {
  clearInterval(interval);
  await prisma.$disconnect();
  process.exit(exitCode);
}

let interval;

try {
  interval = await bootstrap();
} catch (err) {
  console.error("Worker bootstrap failed", err);
  await shutdown(interval, 1);
}

process.on("SIGINT", async () => {
  await shutdown(interval, 0);
});

process.on("SIGTERM", async () => {
  await shutdown(interval, 0);
});
