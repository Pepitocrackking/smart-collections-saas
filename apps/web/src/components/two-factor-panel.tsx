"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { postAuth } from "@/lib/auth-http";
import { regenerateBackupCodesAction, startTwoFactorAction } from "@/lib/security-actions";
import { Field, FormMessage, Input, SubmitButton } from "@/components/ui/form";
import { Card } from "@/components/ui/misc";
import type { TwoFactorSetupState } from "@/lib/security-types";

type ConfirmState = { ok?: boolean; message?: string };

function BackupCodes({ codes }: { codes: string[] }) {
  return (
    <div className="rounded-md border border-amber-200 bg-amber-50 p-3">
      <p className="mb-2 text-sm font-medium text-amber-900">
        Guarda estos códigos de respaldo en un lugar seguro. Cada uno sirve una vez si pierdes tu
        teléfono, y no se vuelven a mostrar.
      </p>
      <ul data-testid="backup-codes" className="grid grid-cols-2 gap-1 font-mono text-sm">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
    </div>
  );
}

function Activate({
  start,
  startAction,
  confirm,
  onConfirm,
  onDone,
}: {
  start: TwoFactorSetupState;
  startAction: (formData: FormData) => void;
  confirm: ConfirmState;
  onConfirm: (formData: FormData) => void;
  onDone: () => void;
}) {
  if (confirm.ok && start.setup) {
    return (
      <div className="flex flex-col gap-4">
        <FormMessage state={confirm} />
        <BackupCodes codes={start.setup.backupCodes} />
        <button
          type="button"
          onClick={onDone}
          className="self-start rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Ya los guardé
        </button>
      </div>
    );
  }

  if (start.setup) {
    return (
      <div className="flex flex-col gap-4">
        <ol className="list-decimal pl-5 text-sm text-slate-700">
          <li>Abre una app de autenticación (Google Authenticator, Authy, 1Password…).</li>
          <li>Escanea el QR o escribe la clave a mano.</li>
          <li>Escribe aquí el código de 6 dígitos que te muestra.</li>
        </ol>
        {/* data URL generada en el servidor: no se llama a ningún servicio externo */}
        <img
          src={start.setup.qr}
          alt="Código QR para tu app de autenticación"
          width={220}
          height={220}
        />
        <p className="text-sm">
          Clave manual:{" "}
          <code data-testid="totp-secret" className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">
            {start.setup.secret}
          </code>
        </p>
        <BackupCodes codes={start.setup.backupCodes} />
        <form action={onConfirm} className="flex flex-col gap-3">
          <FormMessage state={confirm} />
          <Field label="Código de la app" name="code">
            <Input name="code" inputMode="numeric" autoComplete="one-time-code" required />
          </Field>
          <SubmitButton pendingText="Verificando…">Activar</SubmitButton>
        </form>
      </div>
    );
  }

  return (
    <form action={startAction} className="flex flex-col gap-3">
      <p className="text-sm text-slate-600">
        Además de tu contraseña, te pediremos un código de tu teléfono al iniciar sesión.
      </p>
      {start.message && <FormMessage state={{ message: start.message }} />}
      <Field label="Tu contraseña actual" name="password">
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      <SubmitButton pendingText="Preparando…">Activar verificación en dos pasos</SubmitButton>
    </form>
  );
}

function Manage({
  onDisable,
  disableError,
}: {
  onDisable: (formData: FormData) => void;
  disableError?: string;
}) {
  const [codes, codesAction] = useActionState(regenerateBackupCodesAction, {});
  const [confirmOff, setConfirmOff] = useState(false);
  return (
    <div className="flex flex-col gap-6">
      <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700" role="status">
        La verificación en dos pasos está <strong>activada</strong>.
      </p>

      <form action={codesAction} className="flex flex-col gap-3">
        <h3 className="font-semibold">Códigos de respaldo</h3>
        <p className="text-sm text-slate-600">Generar códigos nuevos invalida los anteriores.</p>
        {codes.message && <FormMessage state={{ message: codes.message }} />}
        {codes.backupCodes && <BackupCodes codes={codes.backupCodes} />}
        <Field label="Tu contraseña actual" name="password">
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
        <SubmitButton pendingText="Generando…">Generar códigos nuevos</SubmitButton>
      </form>

      <form action={onDisable} className="flex flex-col gap-3 border-t border-slate-200 pt-4">
        <h3 className="font-semibold text-red-700">Desactivar</h3>
        {disableError && <FormMessage state={{ message: disableError }} />}
        {!confirmOff ? (
          <button
            type="button"
            onClick={() => setConfirmOff(true)}
            className="self-start rounded-md border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50"
          >
            Desactivar verificación en dos pasos
          </button>
        ) : (
          <>
            <Field label="Tu contraseña actual" name="disable-password">
              <Input
                name="password"
                type="password"
                autoComplete="current-password"
                required
                id="disable-password"
              />
            </Field>
            <SubmitButton pendingText="Desactivando…">Confirmar y desactivar</SubmitButton>
          </>
        )}
      </form>
    </div>
  );
}

function Panel({
  enabled,
  notice,
  onDisabled,
}: {
  enabled: boolean;
  notice?: string;
  onDisabled: () => void;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  // El estado vive aquí, no en <Activate>/<Manage>: al activar, la sesión cambia, Next vuelve a pintar
  // la página con `enabled = true` y, si el estado estuviera dentro, se perderían los códigos de
  // respaldo que el usuario todavía tiene que guardar.
  const [start, startAction] = useActionState(startTwoFactorAction, {});
  const [confirm, setConfirm] = useState<ConfirmState>({});
  const [disableError, setDisableError] = useState<string>();
  const [dismissed, setDismissed] = useState(false);
  const activating = !dismissed && (!enabled || (confirm.ok && start.setup));

  async function onConfirm(formData: FormData) {
    const code = String(formData.get("code") ?? "").replace(/\s+/g, "");
    if (code.length < 6) return setConfirm({ message: "Escribe el código." });
    const res = await postAuth("/two-factor/verify-totp", { code });
    if (!res.ok) return setConfirm({ message: res.message });
    setConfirm({ ok: true, message: "Verificación en dos pasos activada." });
    startTransition(() => router.refresh());
  }

  async function onDisable(formData: FormData) {
    const res = await postAuth("/two-factor/disable", {
      password: String(formData.get("password")),
    });
    if (!res.ok) return setDisableError(res.message);
    onDisabled();
    startTransition(() => router.refresh());
  }

  return (
    <Card>
      {notice && !enabled && (
        <p
          role="status"
          className="mb-4 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700"
        >
          {notice}
        </p>
      )}
      {activating ? (
        <Activate
          start={start}
          startAction={startAction}
          confirm={confirm}
          onConfirm={onConfirm}
          onDone={() => setDismissed(true)}
        />
      ) : (
        <Manage onDisable={onDisable} disableError={disableError} />
      )}
    </Card>
  );
}

export function TwoFactorPanel({ enabled }: { enabled: boolean }) {
  // Al desactivar se remonta el panel (key) para descartar el QR y los códigos de la activación anterior.
  const [epoch, setEpoch] = useState(0);
  const [notice, setNotice] = useState<string>();
  return (
    <Panel
      key={epoch}
      enabled={enabled}
      notice={notice}
      onDisabled={() => {
        setNotice("Verificación en dos pasos desactivada.");
        setEpoch((e) => e + 1);
      }}
    />
  );
}
