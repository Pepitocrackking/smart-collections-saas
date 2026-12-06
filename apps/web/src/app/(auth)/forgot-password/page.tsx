import { ForgotPasswordForm } from "@/components/forgot-password-form";

export const metadata = { title: "Recuperar contraseña · Smart Collections" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="mb-1 text-xl font-bold">Recuperar contraseña</h1>
      <p className="mb-5 text-sm text-slate-600">
        Escribe tu correo y te enviamos un enlace para elegir una contraseña nueva.
      </p>
      <ForgotPasswordForm />
    </>
  );
}
