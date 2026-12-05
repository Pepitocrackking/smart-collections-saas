import { notFound } from "next/navigation";
import { RuleForm } from "@/components/rule-form";
import { Card, PageHeader } from "@/components/ui/misc";
import { createRuleAction } from "@/lib/dunning-actions";
import { canWrite, requireOrg } from "@/lib/org";

export const metadata = { title: "Nueva regla · Smart Collections" };

export default async function NewRulePage() {
  const { role } = await requireOrg();
  if (!canWrite(role)) notFound();
  return (
    <>
      <PageHeader title="Nueva regla de cobranza" />
      <Card>
        <RuleForm action={createRuleAction} />
      </Card>
    </>
  );
}
