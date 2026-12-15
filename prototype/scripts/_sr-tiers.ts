import "dotenv/config";
import { AI } from "../config/settings.js";
console.log(JSON.stringify({ chatKey: AI.slingring.apiKeyEnvVar, embedKey: (AI.slingring as any).embedApiKeyEnvVar, models: AI.slingring.models }));
