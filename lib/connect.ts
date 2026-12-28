import "server-only";
import { isClerkAuthInfo, type McpAuthOptions } from "@clerk/mcp-tools/next";
import type { Caller } from "./claude.ts";
import { whoIs } from "./who.ts";

/** The one address Claude connects to. Vercel supplies its production domain by itself. */
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export const mcpAuthOptions = {
  resourceUrl: process.env.MCP_RESOURCE_URL?.trim() || (host ? `https://${host}/mcp` : "http://localhost:3000/mcp"),
  requiredScopes: ["profile"],
  discoverable: false,   // nothing is visible without signing in, not even the tool list
  reporting: false,      // no activity is reported to Clerk
} satisfies McpAuthOptions;

/** The same family list as the app. Signing in is not enough. */
export async function caller(ctx: unknown): Promise<Caller> {
  const info = (ctx as { http?: { authInfo?: unknown } })?.http?.authInfo;
  if (!isClerkAuthInfo(info as never)) return { stop: "Not signed in." };
  const me = await whoIs((info as { extra: { userId: string } }).extra.userId);
  return me.ok ? { id: me.id, name: me.name } : { stop: "This planner is private to one family." };
}
