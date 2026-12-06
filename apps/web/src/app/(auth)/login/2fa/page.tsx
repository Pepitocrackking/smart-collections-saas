import { LoginTwoFactorForm } from "@/components/login-two-factor-form";

export const metadata = { title: "Verificación en dos pasos · Smart Collections" };

export default function LoginTwoFactorPage() {
  return (
    <>
      <h1 className="mb-1 text-xl font-bold">Verificación en dos pasos</h1>
      <p className="mb-5 text-sm text-slate-600">
        Abre tu app de autenticación y escribe el código para terminar de entrar.
      </p>
      <LoginTwoFactorForm />
    </>
  );
}
