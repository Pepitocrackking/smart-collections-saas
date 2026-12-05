import { notFound } from "next/navigation";
import { dunning_rules, eq } from "@smart-collections/db";
import { ConfirmButton } from "@/components/confirm-button";
import { RuleForm } from "@/components/rule-form";
import { Card, PageHeader } from "@/components/ui/misc";
import { deleteRuleAction, updateRuleAction } from "@/lib/dunning-actions";
import { isUuid } from "@/lib/ids";
import { canWrite, requireOrg } from "@/lib/org";

export const metadata = { title: "Regla de cobranza · Smart Collections" };

export default async function RulePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { run, role } = await requireOrg();
  const [rule] = await run((tx) =>
    tx.select().from(dunning_rules).where(eq(dunning_rules.id, id)).limit(1),
  );
  if (!rule) notFound();
  const writable = canWrite(role);

  return (
    <>
      <PageHeader title={rule.name} description={writable ? "Edita la regla." : "Solo lectura."} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <RuleForm action={updateRuleAction.bind(null, id)} initial={rule} readOnly={!writable} />
        </Card>
        {writable && (
          <Card className="self-start">
            <h2 className="mb-1 font-semibold text-red-700">Eliminar regla</h2>
            <p className="mb-3 text-sm text-slate-600">
              Los mensajes ya enviados con esta regla se conservan en el historial.
            </p>
            <form action={deleteRuleAction.bind(null, id)}>
              <ConfirmButton
                message="¿Eliminar esta regla?"
                className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                Eliminar regla
              </ConfirmButton>
            </form>
          </Card>
        )}
      </div>
    </>
  );
}
