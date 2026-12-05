export default function PayNotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-2 px-4 text-center">
      <h1 className="text-2xl font-bold">Enlace no válido</h1>
      <p className="text-sm text-slate-600">
        Este enlace de pago no existe o fue modificado. Revisa que esté completo o pídele a la
        empresa que te lo envíe de nuevo.
      </p>
    </main>
  );
}
