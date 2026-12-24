import { Router } from "express";

export type ReadinessCheck = () => Promise<void>;

export function createHealthRouter(readinessCheck: ReadinessCheck): Router {
  const router = Router();

  router.get("/live", (_request, response) => {
    response.status(200).json({
      status: "ok",
      timestamp: new Date().toISOString(),
    });
  });

  router.get("/ready", async (_request, response) => {
    try {
      await readinessCheck();
      response.status(200).json({
        status: "ready",
        timestamp: new Date().toISOString(),
      });
    } catch {
      response.status(503).json({
        status: "not_ready",
        timestamp: new Date().toISOString(),
      });
    }
  });

  return router;
}
