// is the main model answering? (runBlocks.modelAnswers — the check the metric prompt names)
import "dotenv/config";
import { modelAnswers } from "../src/checks/runBlocks.js";
import { lastProviderUsed, lastServedModel } from "../src/ai/llm.js";
const r = await modelAnswers();
console.log(JSON.stringify({ ...r, provider: lastProviderUsed, served: lastServedModel, at: new Date().toISOString() }));
process.exit(0);
