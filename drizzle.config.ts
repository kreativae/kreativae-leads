import { defineConfig } from "drizzle-kit";

// O .json antigo passava o texto "process.env.DATABASE_URL" como URL — JSON
// não lê variável de ambiente, então push/migrate nunca achavam o banco.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
});
