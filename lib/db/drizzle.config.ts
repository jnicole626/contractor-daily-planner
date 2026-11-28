import { defineConfig } from "drizzle-kit";
import path from "path";

const databaseUrl =
  process.env.NEONSIGNIN_DATABASE_URL_UNPOOLED ??
  process.env.DATABASE_URL ??
  process.env.NEONSIGNIN_DATABASE_URL;

if (!databaseUrl) {
  throw new Error(
    "DATABASE_URL or NEONSIGNIN_DATABASE_URL must be set before running migrations.",
  );
}

export default defineConfig({
  schema: path.join(__dirname, "./src/schema/index.ts"),
  dialect: "postgresql",
  dbCredentials: {
    url: databaseUrl,
  },
});
