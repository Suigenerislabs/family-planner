import { run } from "@/lib/jobs";
import { queue } from "@/lib/queue";
import type { Job } from "@/lib/remind";

// Vercel makes this route private: vercel.json hands it to the queue, and it has no public address.
export const POST = queue.handleCallback<Job>(async (job) => run(job), { retry: (_e, m) => (m.deliveryCount > 6 ? { acknowledge: true } : { afterSeconds: 60 * m.deliveryCount }) });
