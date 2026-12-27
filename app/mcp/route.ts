import { clerkInstrumentHandler } from "@clerk/mcp-tools/next";
import { createMcpHandler } from "mcp-handler";
import { tools } from "@/lib/claude";
import { caller, mcpAuthOptions } from "@/lib/connect";
import { db } from "@/lib/db";
import { save } from "@/lib/save";
import { family } from "@/lib/who";

export const maxDuration = 60;

const handler = createMcpHandler((server) => tools(server, { q: (s, p) => db().query(s, p), save, caller, people: family }), { serverInfo: { name: "family-planner", version: "1.0.0" } });
const route = clerkInstrumentHandler(handler, mcpAuthOptions);

export { route as GET, route as POST, route as DELETE };
