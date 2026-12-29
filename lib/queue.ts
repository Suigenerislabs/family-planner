import "server-only";
import { QueueClient } from "@vercel/queue";

// A message always comes back to the version that sent it. `live` in lib/jobs.ts makes a version that has been replaced stand down.
// The `Queue` class would follow the live version by itself, but Vercel refuses that for this project ("follow is not enabled").
export const queue = new QueueClient();
