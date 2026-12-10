const GENERIC = "Algo deu errado. Tente de novo em instantes.";

/** Database rules raise their own Portuguese messages with code P0001; anything else stays generic. */
export function friendlyError(error: unknown): string {
  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    error.code === "P0001" &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }
  return GENERIC;
}

export function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "E-mail ou senha incorretos.";
  if (m.includes("email not confirmed")) return "Confirme o seu e-mail pelo link que enviamos antes de entrar.";
  if (m.includes("already registered")) return "Já existe uma conta com este e-mail. Tente entrar.";
  if (m.includes("password")) return "Escolha uma senha mais forte, com pelo menos 8 caracteres.";
  if (m.includes("rate limit") || m.includes("security purposes")) {
    return "Muitas tentativas seguidas. Espere um pouco e tente de novo.";
  }
  return GENERIC;
}
