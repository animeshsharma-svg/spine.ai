import "dotenv/config";
import { dbQuery } from "../src/packs/procol.js";
const sql = process.argv[2];
console.log(JSON.stringify(await dbQuery(sql), null, 0));
process.exit(0);
