/** Formats a timestamp or a plain YYYY-MM-DD date for Brazilian readers. */
export function formatDate(value: string): string {
  const date = value.length === 10 ? new Date(`${value}T12:00:00`) : new Date(value);
  return date.toLocaleDateString("pt-BR");
}
