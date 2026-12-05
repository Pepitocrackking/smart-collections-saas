import { readFileSync } from "node:fs";
import { join } from "node:path";

interface Workflow {
  nodes: { name: string; type: string; parameters: Record<string, unknown> }[];
  connections: Record<string, { main: { node: string }[][] }>;
}

const workflow = JSON.parse(
  readFileSync(join(__dirname, "../../../../workflows/n8n-collection.json"), "utf8"),
) as Workflow;

describe("workflows/n8n-collection.json", () => {
  it("es importable: nodos con nombre único y conexiones que apuntan a nodos existentes", () => {
    const names = workflow.nodes.map((n) => n.name);
    expect(new Set(names).size).toBe(names.length);
    for (const [from, outputs] of Object.entries(workflow.connections)) {
      expect(names).toContain(from);
      for (const branch of outputs.main)
        for (const target of branch) expect(names).toContain(target.node);
    }
  });

  it("recibe el webhook con raw body y verifica la firma con el mismo esquema que la API", () => {
    const hook = workflow.nodes.find((n) => n.type === "n8n-nodes-base.webhook");
    expect(hook?.parameters).toMatchObject({ httpMethod: "POST", options: { rawBody: true } });
    const code = String(
      workflow.nodes.find((n) => n.name === "Verificar firma")?.parameters.jsCode,
    );
    expect(code).toContain("createHmac('sha256'");
    expect(code).toContain("timestamp + '.' + raw"); // = signWebhook(secret, timestamp, body)
    expect(code).toContain("timingSafeEqual");
    expect(code).toContain("<= 300"); // anti-replay de 5 minutos
  });
});
