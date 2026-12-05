import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Iniciar sesión · Smart Collections" };

export default function LoginPage() {
  return (
    <>
      <h1 className="mb-1 text-xl font-bold">Iniciar sesión</h1>
      <p className="mb-5 text-sm text-slate-600">Accede a tu panel de cobranza.</p>
      <AuthForm mode="login" />
    </>
  );
}
