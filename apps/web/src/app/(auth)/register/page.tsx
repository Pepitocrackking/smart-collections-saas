import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Crear cuenta · Smart Collections" };

export default function RegisterPage() {
  return (
    <>
      <h1 className="mb-1 text-xl font-bold">Crear cuenta</h1>
      <p className="mb-5 text-sm text-slate-600">Empieza a cobrar sin perseguir a nadie.</p>
      <AuthForm mode="register" />
    </>
  );
}
