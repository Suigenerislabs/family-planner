import "server-only";
import { lookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { brotliDecompressSync, gunzipSync, inflateSync } from "node:zlib";

// Only public addresses. The check happens where the connection is made, so a name cannot change in between.
const inside = new BlockList();
for (const [ip, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) inside.addSubnet(ip, bits, "ipv4");
const open = (host: string, _o: unknown, done: (e: Error | null, a: unknown, f?: number) => void) => lookup(host, { family: 4, all: true }, (e, all) => {
  if (e || !all.length || all.some((a) => inside.check(a.address, "ipv4"))) return done(e ?? new Error("not public"), "");
  (_o as { all?: boolean })?.all ? done(null, all) : done(null, all[0].address, 4);
});
const MOST = 4_000_000;

function once(url: URL): Promise<{ to?: string; html?: string }> {
  return new Promise((ok, no) => {
    if (!/^https?:$/.test(url.protocol) || url.port || url.username || url.password || isIP(url.hostname.replace(/^\[|\]$/g, "")) || !url.hostname.includes(".")) return no(new Error("address"));
    const req = (url.protocol === "https:" ? https : http).get(url, { lookup: open as LookupFunction, signal: AbortSignal.timeout(9000), headers: { "User-Agent": "Mozilla/5.0 (compatible; FamilyPlanner/1.0)", Accept: "text/html", "Accept-Language": "en,af", "Accept-Encoding": "gzip" } }, (res) => {
      const code = res.statusCode ?? 0;
      if (code >= 300 && code < 400 && res.headers.location) { res.destroy(); return ok({ to: res.headers.location }); }
      if (code !== 200 || !/html/.test(res.headers["content-type"] ?? "")) { res.destroy(); return no(new Error(`answer ${code}`)); }
      const parts: Buffer[] = []; let size = 0;
      res.on("data", (d: Buffer) => { size += d.length; if (size > MOST) { res.destroy(); no(new Error("too big")); } else parts.push(d); });
      res.on("error", no);
      res.on("end", () => { try { const b = Buffer.concat(parts), how = res.headers["content-encoding"], o = { maxOutputLength: MOST * 2 }; ok({ html: (how === "gzip" ? gunzipSync(b, o) : how === "br" ? brotliDecompressSync(b, o) : how === "deflate" ? inflateSync(b, o) : b).toString("utf8") }); } catch (e) { no(e as Error); } });
    });
    req.on("error", no);
  });
}
/** Reads one public web page, and follows it when it has moved. */
export async function page(address: string): Promise<{ html: string; url: string }> {
  let url = new URL(address);
  for (let i = 0; i < 5; i++) { const r = await once(url); if (r.html !== undefined) return { html: r.html, url: url.href }; url = new URL(r.to!, url); }
  throw new Error("moved too often");
}
