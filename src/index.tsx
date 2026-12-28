import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";

import fastifyCookie from "@fastify/cookie";
import fastifyFormbody from "@fastify/formbody";
import fastifyJwt from "@fastify/jwt";
import fastifyMultipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance } from "fastify";

import db from "./db/db";
import { Jobs } from "./db/types";
import { AUTO_DELETE_EVERY_N_HOURS, WEBROOT } from "./helpers/env";
import { outputDir, uploadsDir } from "./helpers/paths";
import "./helpers/printVersions";
import { scheduleDelayed, type ScheduledTask } from "./helpers/scheduleDelayed";
import { chooseConverterRoutes } from "./pages/chooseConverter";
import { convertRoutes } from "./pages/convert";
import { deleteFileRoutes } from "./pages/deleteFile";
import { deleteJobRoutes } from "./pages/deleteJob";
import { downloadRoutes } from "./pages/download";
import { healthcheckRoutes } from "./pages/healthcheck";
import { historyRoutes } from "./pages/history";
import { listConvertersRoutes } from "./pages/listConverters";
import { resultsRoutes } from "./pages/results";
import { rootRoutes } from "./pages/root";
import { statsRoutes } from "./pages/stats";
import { toolsApiRoutes } from "./pages/toolsApi";
import { uploadRoutes } from "./pages/upload";
import { userRoutes } from "./pages/user";
import { versionApiRoutes } from "./pages/versionApi";

const app = Fastify({
  logger: false,
  bodyLimit: 1024 * 1024 * 1024,
  trustProxy: true,
});

await app.register(fastifyCookie);
await app.register(fastifyFormbody);
await app.register(fastifyMultipart, {
  limits: {
    fileSize: 1024 * 1024 * 1024,
  },
});
await app.register(fastifyJwt, {
  secret: process.env.JWT_SECRET || randomUUID(),
});

const prefix = WEBROOT && WEBROOT !== "/" ? WEBROOT.replace(/\/+$/, "") : "";

await app.register(fastifyStatic, {
  root: path.resolve(process.cwd(), "public"),
  prefix: prefix ? `${prefix}/` : "/",
});

let generatedCss: string | null = null;
const prebuiltCssPath = path.resolve(process.cwd(), "public", "generated.css");
if (process.env.NODE_ENV !== "production" && !existsSync(prebuiltCssPath)) {
  try {
    const { generateTailwind } = await import("./helpers/tailwind");
    const result = await generateTailwind();
    generatedCss = result.css;
  } catch (err) {
    console.warn("Could not generate Tailwind CSS at runtime:", err);
  }
}

const registerRoutes = async (instance: FastifyInstance) => {
  if (generatedCss !== null) {
    instance.get("/generated.css", async (_req, reply) => {
      return reply.type("text/css; charset=utf-8").send(generatedCss);
    });
  }

  await instance.register(userRoutes);
  await instance.register(rootRoutes);
  await instance.register(uploadRoutes);
  await instance.register(historyRoutes);
  await instance.register(convertRoutes);
  await instance.register(downloadRoutes);
  await instance.register(deleteJobRoutes);
  await instance.register(resultsRoutes);
  await instance.register(deleteFileRoutes);
  await instance.register(listConvertersRoutes);
  await instance.register(chooseConverterRoutes);
  await instance.register(statsRoutes);
  await instance.register(toolsApiRoutes);
  await instance.register(versionApiRoutes);
  await instance.register(healthcheckRoutes);
};

if (prefix) {
  await app.register(registerRoutes, { prefix });
} else {
  await app.register(registerRoutes);
}

app.setNotFoundHandler((req, reply) => {
  console.warn(`404: ${req.method} ${req.url}`);
  reply.status(404).send({ message: "Not Found" });
});

app.setErrorHandler((error, _req, reply) => {
  console.error(error);
  const statusCode =
    typeof (error as { statusCode?: unknown }).statusCode === "number"
      ? (error as { statusCode: number }).statusCode
      : 500;
  reply.status(statusCode).send({ message: "Internal Server Error" });
});

try {
  mkdirSync(uploadsDir, { recursive: true });
  mkdirSync(outputDir, { recursive: true });
} catch {
  // Ignore if filesystem is read-only until upload time.
}

const port = Number(process.env.PORT) || 3000;
const host = "0.0.0.0";

try {
  await app.listen({ port, host });
  console.log(`ConvertX server running at http://${host}:${port}${prefix}`);
} catch (err) {
  console.error("Failed to start ConvertX server:", err);
  process.exit(1);
}

const MILLISECONDS_PER_HOUR = 60 * 60 * 1000;
const autoDeleteIntervalMs = AUTO_DELETE_EVERY_N_HOURS * MILLISECONDS_PER_HOUR;
let clearJobsTimer: ScheduledTask | undefined;

const clearJobs = () => {
  const jobs = db
    .query("SELECT * FROM jobs WHERE date_created < ?")
    .as(Jobs)
    .all(new Date(Date.now() - autoDeleteIntervalMs).toISOString());

  for (const job of jobs) {
    rmSync(`${outputDir}${job.user_id}/${job.id}`, {
      recursive: true,
      force: true,
    });
    rmSync(`${uploadsDir}${job.user_id}/${job.id}`, {
      recursive: true,
      force: true,
    });
    db.query("DELETE FROM jobs WHERE id = ?").run(job.id);
  }

  clearJobsTimer = scheduleDelayed(autoDeleteIntervalMs, clearJobs);
};

if (AUTO_DELETE_EVERY_N_HOURS > 0) {
  clearJobs();
}

let isShuttingDown = false;
const handleShutdown = async () => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  if (clearJobsTimer) {
    clearJobsTimer.cancel();
  }
  try {
    await app.close();
    db.close();
    process.exit(0);
  } catch (error) {
    console.error("Error during graceful shutdown:", error);
    process.exit(1);
  }
};

process.on("SIGINT", () => void handleShutdown());
process.on("SIGTERM", () => void handleShutdown());
