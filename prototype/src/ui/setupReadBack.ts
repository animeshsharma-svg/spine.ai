/**
 * READ THE STARTING EVENT BACK (execution brief, cause A): after the API build and before step 1, what Procol's
 * records really hold for the run's own event — each vendor's latest price and quantity per line of the pricing
 * round, and each line's requested quantity. SELECT only, scoped to the event the run just built.
 *
 * 1 Dec: every API-built event carried Vendor 1 at 139 (the builder's default) while the case said 100, and the
 * case went on to judge the screen against 100. The runner now compares (stateRecipe.readBackDiff) and stops with
 * "Set-up did not work" before the case's own steps when they differ.
 */
import pg from "pg";
import { decodeId } from "../checks/procolIds.js";
import type { ReadBackRow } from "./stateRecipe.js";

let pool: pg.Pool | null = null;
async function read<T = any>(sql: string, params: unknown[]): Promise<T[]> {
  if (!/^\s*(select|with)\b/i.test(sql)) throw new Error("read-only: only SELECT / WITH");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set — Procol's records cannot be read");
  pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 2, statement_timeout: 20000 });
  return (await pool.query(sql, params)).rows as T[];
}

/** The event's vendor-lines: latest live price per vendor per line, lines numbered 1, 2, … in the round's own order. */
export async function readBackEvent(ctx: { eventGroupUuid?: unknown; stageUuid?: unknown }): Promise<ReadBackRow[]> {
  const eg = typeof ctx.eventGroupUuid === "string" ? decodeId(ctx.eventGroupUuid) : undefined;
  if (!eg) throw new Error("the build did not say which event it made");
  const stage = typeof ctx.stageUuid === "string" ? decodeId(ctx.stageUuid) : undefined;
  const rows = await read<{ vendor: string; line: number; price: string; qty: string; line_qty: string }>(
    `with lines as (
       select tp.id, tp.quantity, row_number() over (partition by tp.trade_request_id order by tp."order" nulls last, tp.id) as line
         from trade_requests t join trade_products tp on tp.trade_request_id = t.id
        where t.event_group_id = $1 and ($2::bigint is null or t.id = $2::bigint)
     )
     select distinct on (btp.company_id, l.id) c.name as vendor, l.line, btp.price, btp.quantity as qty, l.quantity as line_qty
       from lines l
       join bid_trade_products btp on btp.trade_product_id = l.id and btp.status = 1
       join companies c on c.id = btp.company_id
      order by btp.company_id, l.id, btp.id desc`,
    [eg, stage ?? null],
  );
  return rows.map((r) => ({ vendorName: String(r.vendor ?? ""), line: Number(r.line), price: Number(r.price), qty: Number(r.qty), lineQty: Number(r.line_qty) }));
}
