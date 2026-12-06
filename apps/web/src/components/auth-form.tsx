"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction, registerAction } from "@/lib/auth-actions";
import { Field, FormMessage, Input, SubmitButton } from "@/components/ui/form";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const isLogin = mode === "login";
  const [state, action] = useActionState(isLogin ? loginAction : registerAction, {});

  return (
    <form action={action} className="flex flex-col gap-4">
      <FormMessage state={state} />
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
      <Field
        label="Contraseña"
        name="password"
        error={state.errors?.password}
        hint={isLogin ? undefined : "Mínimo 8 caracteres"}
      >
        <Input
          name="password"
          type="password"
          autoComplete={isLogin ? "current-password" : "new-password"}
          required
          minLength={isLogin ? undefined : 8}
          error={state.errors?.password}
        />
      </Field>
      {isLogin && (
        <Link
          href="/forgot-password"
          className="-mt-2 self-end text-xs font-medium text-indigo-600 hover:underline"
        >
          ¿Olvidaste tu contraseña?
        </Link>
      )}
      <SubmitButton pendingText={isLogin ? "Entrando…" : "Creando cuenta…"}>
        {isLogin ? "Iniciar sesión" : "Crear cuenta"}
      </SubmitButton>
      <p className="text-center text-sm text-slate-600">
        {isLogin ? (
          <>
            ¿No tienes cuenta?{" "}
            <Link href="/register" className="font-medium text-indigo-600 hover:underline">
              Regístrate
            </Link>
          </>
        ) : (
          <>
            ¿Ya tienes cuenta?{" "}
            <Link href="/login" className="font-medium text-indigo-600 hover:underline">
              Inicia sesión
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
