import { Router, type IRouter } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";
import { checkOllamaHealth, getOllamaModel } from "../lib/ollama-client";

const router: IRouter = Router();

router.get("/healthz", (_req, res) => {
  const data = HealthCheckResponse.parse({ status: "ok" });
  res.json(data);
});

router.get("/trinetra/status", async (_req, res) => {
  const model = getOllamaModel();
  const health = await checkOllamaHealth(2000);
  res.json({
    assistant: "TRINETRA AI",
    product: "SentrixAI Security Intelligence",
    reachable: health.reachable,
    model,
    installedModels: health.models,
    status: health.reachable ? "ONLINE" : "OFFLINE",
    mode: health.reachable ? "LOCAL_AI" : "RULE-BASED FALLBACK",
  });
});

export default router;
