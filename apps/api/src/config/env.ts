import { config as loadDotenv } from "dotenv";
import { resolve } from "node:path";
import { loadConfig } from "@quepii/config";

const root = resolve(import.meta.dirname, "../../../../");
loadDotenv({ path: resolve(root, ".env") });
loadDotenv({ path: resolve(root, ".env.development"), override: false });

export const env = loadConfig(process.env);
