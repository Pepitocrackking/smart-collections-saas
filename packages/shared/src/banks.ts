/**
 * Bancos venezolanos (código SUDEBAN). El banco de Pago Móvil y de transferencia se ELIGE de esta lista:
 * un texto libre permitiría datos de pago inventados o con typos en el portal que ve el cliente. El valor
 * guardado es la etiqueta `Nombre (código)`, igual que ya traían los datos de ejemplo.
 */
export const VE_BANKS = [
  { code: "0102", name: "Banco de Venezuela" },
  { code: "0104", name: "Venezolano de Crédito" },
  { code: "0105", name: "Mercantil" },
  { code: "0108", name: "Provincial" },
  { code: "0114", name: "Bancaribe" },
  { code: "0115", name: "Banco Exterior" },
  { code: "0116", name: "BOD" },
  { code: "0128", name: "Banco Caroní" },
  { code: "0134", name: "Banesco" },
  { code: "0137", name: "Sofitasa" },
  { code: "0138", name: "Banco Plaza" },
  { code: "0146", name: "Bangente" },
  { code: "0151", name: "BFC Banco Fondo Común" },
  { code: "0156", name: "100% Banco" },
  { code: "0157", name: "DelSur" },
  { code: "0163", name: "Banco del Tesoro" },
  { code: "0166", name: "Banco Agrícola de Venezuela" },
  { code: "0168", name: "Bancrecer" },
  { code: "0169", name: "Mi Banco" },
  { code: "0171", name: "Banco Activo" },
  { code: "0172", name: "Bancamiga" },
  { code: "0173", name: "Banco Internacional de Desarrollo" },
  { code: "0174", name: "Banplus" },
  { code: "0175", name: "Banco Bicentenario" },
  { code: "0177", name: "Banfanb" },
  { code: "0191", name: "BNC Nacional de Crédito" },
] as const;

export const bankLabel = (b: { code: string; name: string }) => `${b.name} (${b.code})`;

export const VE_BANK_LABELS: readonly string[] = VE_BANKS.map(bankLabel);

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();

/**
 * Convierte un valor guardado (etiqueta exacta, solo el nombre o solo el código) a la etiqueta de la
 * lista; "" si no corresponde a ningún banco. Sirve para datos anteriores a la lista cerrada.
 */
export function resolveBank(value: string | null | undefined): string {
  const v = fold(value ?? "");
  if (!v) return "";
  const hit = VE_BANKS.find(
    (b) =>
      fold(bankLabel(b)) === v || fold(b.name) === v || b.code === v || v.includes(`(${b.code})`),
  );
  return hit ? bankLabel(hit) : "";
}
