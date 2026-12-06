/** Estados de los formularios de seguridad de la cuenta (2FA). Aparte de las acciones: un archivo
 *  "use server" solo puede exportar funciones. */
export type TwoFactorSetupState = {
  message?: string;
  /** Paso 1 hecho: hay que escanear el QR y confirmar un código. */
  setup?: { qr: string; secret: string; backupCodes: string[] };
  /** Activación o desactivación completada. */
  done?: "enabled" | "disabled";
};

export type BackupCodesState = { message?: string; backupCodes?: string[] };
