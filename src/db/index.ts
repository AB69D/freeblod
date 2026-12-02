import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const g = globalThis as typeof globalThis & { __fbbPg?: ReturnType<typeof postgres> };

const client =
  g.__fbbPg ??
  postgres(process.env.DATABASE_URL || "postgres://localhost:5432/free_blood_bank", { max: 5, prepare: false });

if (process.env.NODE_ENV !== "production") g.__fbbPg = client;

export const db = drizzle(client, { schema });
