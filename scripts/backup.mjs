// Database backup: node scripts/backup.mjs   (needs `pg_dump` installed)
import { execFileSync } from "node:child_process";
import fs from "node:fs";

try {
  process.loadEnvFile?.(".env");
} catch {}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set (.env)");
  process.exit(1);
}
fs.mkdirSync("backups", { recursive: true });
const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 16);
const file = `backups/fbb-${stamp}.sql`;
execFileSync("pg_dump", ["--no-owner", "--no-privileges", "-f", file, url], { stdio: "inherit" });
console.log("Backup saved:", file);
