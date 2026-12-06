import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Iniciar sesión · Smart Collections" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string }>;
}) {
  const { reset } = await searchParams;
  return (
    <>
      <h1 className="mb-1 text-xl font-bold">Iniciar sesión</h1>
      <p className="mb-5 text-sm text-slate-600">Accede a tu panel de cobranza.</p>
      {reset === "ok" && (
        <p
          role="status"
          className="mb-4 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700"
        >
          Contraseña actualizada. Inicia sesión con la nueva.
        </p>
      )}
      <AuthForm mode="login" />
    </>
  );
}
