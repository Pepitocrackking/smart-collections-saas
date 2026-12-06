"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resetPasswordAction } from "@/lib/auth-actions";
import { Field, FormMessage, Input, SubmitButton } from "@/components/ui/form";

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPasswordAction, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <FormMessage state={state} />
      <input type="hidden" name="token" value={token} />
      <Field
        label="Nueva contraseña"
        name="password"
        error={state.errors?.password}
        hint="Mínimo 8 caracteres"
      >
        <Input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          error={state.errors?.password}
        />
      </Field>
      <Field label="Repite la contraseña" name="confirm" error={state.errors?.confirm}>
        <Input
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          error={state.errors?.confirm}
        />
      </Field>
      <SubmitButton pendingText="Guardando…">Cambiar contraseña</SubmitButton>
      <p className="text-center text-sm text-slate-600">
        <Link href="/forgot-password" className="font-medium text-indigo-600 hover:underline">
          Pedir otro enlace
        </Link>
      </p>
    </form>
  );
}
