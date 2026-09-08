import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import { join } from "node:path";

export const mlFeatureNames = [
  "flow_duration_ms",
  "total_fwd_packets",
  "total_bwd_packets",
  "flow_bytes_per_second",
  "flow_packets_per_second",
  "fwd_packet_length_mean",
  "bwd_packet_length_mean",
  "syn_flag_count",
  "ack_flag_count",
  "destination_port",
  "failed_logins",
  "unique_destination_ips",
] as const;

export type MlFeatureName = (typeof mlFeatureNames)[number];
export type MlFeatures = Record<MlFeatureName, number>;

type MlProcessResult = Record<string, unknown>;

function pythonPath(): string {
  return process.env.PYTHON_BIN || join(process.cwd(), ".pythonlibs", "bin", "python");
}

function servicePath(): string {
  return join(process.cwd(), "artifacts", "api-server", "ml", "model_service.py");
}

async function runService(args: string[]): Promise<MlProcessResult> {
  await access(servicePath());
  return new Promise((resolve, reject) => {
    const child = spawn(pythonPath(), [servicePath(), ...args], {
      cwd: process.cwd(),
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    child.once("error", reject);
    child.once("close", (code) => {
      if (code !== 0) {
        reject(new Error(stderr.trim() || "ML service failed."));
        return;
      }
      try {
        resolve(JSON.parse(stdout) as MlProcessResult);
      } catch {
        reject(new Error("ML service returned an invalid response."));
      }
    });
  });
}

export function trainThreatModel(): Promise<MlProcessResult> {
  return runService(["--train"]);
}

export function threatModelMetadata(): Promise<MlProcessResult> {
  return runService(["--metadata"]);
}

export function predictThreat(features: MlFeatures): Promise<MlProcessResult> {
  return runService(["--predict-json", JSON.stringify(features)]);
}