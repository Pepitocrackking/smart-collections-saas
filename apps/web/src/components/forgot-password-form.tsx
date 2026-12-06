"use client";

import Link from "next/link";
import { useActionState } from "react";
import { forgotPasswordAction } from "@/lib/auth-actions";
import { Field, FormMessage, Input, SubmitButton } from "@/components/ui/form";

export function ForgotPasswordForm() {
  const [state, action] = useActionState(forgotPasswordAction, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <FormMessage state={state} />
      {!state.ok && (
        <>
          <Field label="Correo electrónico" name="email" error={state.errors?.email}>
            <Input
              name="email"
              type="email"
              autoComplete="email"
              required
              defaultValue={state.values?.email}
              error={state.errors?.email}
            />
          </Field>
          <SubmitButton pendingText="Enviando…">Enviar enlace</SubmitButton>
        </>
      )}
      <p className="text-center text-sm text-slate-600">
        <Link href="/login" className="font-medium text-indigo-600 hover:underline">
          Volver a iniciar sesión
        </Link>
      </p>
    </form>
  );
}
