// Runs once: puts a drawing kept in the Vercel settings on Today, unless the family has chosen a picture already.
import { inflateSync } from "node:zlib";
import pg from "pg";

const raw = process.env.COVER_DRAWING, url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (raw && url && process.env.VERCEL_ENV !== "preview") {
  try {
    const { default: sharp } = await import("sharp"), data = await sharp(inflateSync(Buffer.from(raw, "base64"))).png({ palette: true }).toBuffer();
    {
      const db = new pg.Client({ connectionString: url }); await db.connect();
      try {
        const r = await db.query("insert into pictures (name, data) values ('family', $1) on conflict (name) do nothing", [data]);
        if (r.rowCount) await db.query("update list_version set v = v + 1");
        console.log(r.rowCount ? `Cover saved, ${data.length} bytes` : "The family has a picture already, so it was kept");
      } finally { await db.end(); }
    }
  } catch (e) { console.log("No cover:", e.message); }
}
