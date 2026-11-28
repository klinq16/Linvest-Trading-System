// Start the same standalone bundle used by Docker, including its static assets.
import { cpSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(root, ".next/standalone");
if (!existsSync(path.join(output, "server.js"))) {
  console.error("Chưa có production bundle. Chạy npm run build trước.");
  process.exit(1);
}
cpSync(path.join(root, ".next/static"), path.join(output, ".next/static"), { recursive: true });
if (existsSync(path.join(root, "public"))) cpSync(path.join(root, "public"), path.join(output, "public"), { recursive: true });
const portArgument = process.argv.indexOf("--port");
const port = portArgument >= 0 ? process.argv[portArgument + 1] : process.env.PORT || "3000";
if (!/^\d+$/.test(port || "")) throw new Error("Invalid port");
const child = spawn(process.execPath, [path.join(output, "server.js")], {
  cwd: output,
  stdio: "inherit",
  env: { ...process.env, PORT: port, HOSTNAME: process.env.HOSTNAME || "127.0.0.1" },
});
process.on("SIGINT", () => child.kill("SIGINT"));
process.on("SIGTERM", () => child.kill("SIGTERM"));
child.on("exit", (code) => process.exit(code || 0));
