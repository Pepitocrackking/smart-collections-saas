-- Revisión de seguridad (Fase 10 / tarea 10.4): las funciones de trigger son `security definer` y,
-- por defecto, PUBLIC puede ejecutarlas. No se pueden invocar directamente (Postgres lo impide:
-- «trigger functions can only be called as triggers»), pero no deben exponerse por RPC de PostgREST.
-- Los triggers siguen funcionando: el privilegio EXECUTE no se evalúa al dispararse un trigger.

revoke all on function public.add_creator_as_owner() from public, anon, authenticated;
revoke all on function public.trg_invoice_created() from public, anon, authenticated;
revoke all on function public.trg_invoice_status_changed() from public, anon, authenticated;
revoke all on function public.trg_message_delivered() from public, anon, authenticated;
revoke all on function public.trg_report_created() from public, anon, authenticated;
revoke all on function public.trg_report_reviewed() from public, anon, authenticated;

-- Triggers «security invoker» y el helper de parseo: tampoco deben estar abiertos a anon.
revoke all on function public.invoices_immutable_fields() from public, anon, authenticated;
revoke all on function public.organizations_set_creator() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.try_uuid(text) from public, anon;
grant execute on function public.try_uuid(text) to authenticated, service_role;
