"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { verifyLoginTwoFactorAction } from "@/lib/security-actions";
import { Field, FormMessage, Input, SubmitButton } from "@/components/ui/form";

export function LoginTwoFactorForm() {
  const [state, action] = useActionState(verifyLoginTwoFactorAction, {});
  const [backup, setBackup] = useState(false);
  return (
    <form action={action} className="flex flex-col gap-4">
      <FormMessage state={state} />
      <input type="hidden" name="backup" value={backup ? "1" : "0"} />
      <Field
        label={backup ? "Código de respaldo" : "Código de verificación"}
        name="code"
        hint={
          backup
            ? "Uno de los códigos que guardaste al activar la verificación. Cada uno sirve una sola vez."
            : "Los 6 dígitos que muestra tu app de autenticación."
        }
      >
        <Input
          key={backup ? "backup" : "totp"}
          name="code"
          autoComplete="one-time-code"
          inputMode={backup ? "text" : "numeric"}
          autoFocus
          required
        />
      </Field>
      <SubmitButton pendingText="Verificando…">Verificar</SubmitButton>
      <button
        type="button"
        onClick={() => setBackup((b) => !b)}
        className="text-center text-sm font-medium text-indigo-600 hover:underline"
      >
        {backup ? "Usar el código de mi app" : "Usar un código de respaldo"}
      </button>
      <p className="text-center text-sm text-slate-600">
        <Link href="/login" className="font-medium text-indigo-600 hover:underline">
          Volver a iniciar sesión
        </Link>
      </p>
    </form>
  );
}
