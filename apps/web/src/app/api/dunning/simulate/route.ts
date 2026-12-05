import { forwardActionToApi } from "@/lib/api-proxy";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => ({}));
  return forwardActionToApi("/dunning/simulate", body ?? {});
}
