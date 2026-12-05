import { forwardActionToApi } from "@/lib/api-proxy";

export async function POST() {
  return forwardActionToApi("/dunning/run");
}
