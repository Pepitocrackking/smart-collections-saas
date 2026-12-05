import { forwardToApi } from "@/lib/api-proxy";

export async function POST(request: Request) {
  return forwardToApi(request, "/imports/validate");
}
