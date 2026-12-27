import { metadataCorsHandler, protectedResourceMetadataHandler } from "@clerk/mcp-tools/next";
import { mcpAuthOptions } from "@/lib/connect";

const handler = protectedResourceMetadataHandler(mcpAuthOptions);
const cors = metadataCorsHandler();

export { handler as GET, cors as OPTIONS };
