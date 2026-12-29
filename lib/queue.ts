import "server-only";
import { Queue } from "@vercel/queue";

// Follows the version that is live. The plain `send` would hand a message to the version that sent it, even after a newer one has stricter rules.
export const queue = new Queue();
