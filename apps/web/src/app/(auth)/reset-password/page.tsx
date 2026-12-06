import Link from "next/link";
import { ResetPasswordForm } from "@/components/reset-password-form";

export const metadata = { title: "Nueva contraseña · Smart Collections" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const { token, error } = await searchParams;
  if (!token || error) {
    return (
      <>
        <h1 className="mb-1 text-xl font-bold">Enlace no válido</h1>
        <p className="mb-5 text-sm text-slate-600">
          El enlace venció o ya se usó. Pide uno nuevo para continuar.
        </p>
        <Link
          href="/forgot-password"
          className="block rounded-md bg-indigo-600 px-3 py-2 text-center text-sm font-medium text-white hover:bg-indigo-700"
        >
          Pedir otro enlace
        </Link>
      </>
    );
  }
  return (
    <>
      <h1 className="mb-1 text-xl font-bold">Nueva contraseña</h1>
      <p className="mb-5 text-sm text-slate-600">Elige una contraseña nueva para tu cuenta.</p>
      <ResetPasswordForm token={token} />
    </>
  );
}
