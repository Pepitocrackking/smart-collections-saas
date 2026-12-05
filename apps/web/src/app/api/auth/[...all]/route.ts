import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

// perezoso: Better Auth se crea en la primera petición (no al compilar, cuando aún no hay DATABASE_URL)
export const { GET, POST } = toNextJsHandler({
  handler: (req: Request) => getAuth().handler(req),
});
