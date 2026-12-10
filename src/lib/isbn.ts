/** Keeps only the characters an ISBN can have (digits and a final X). */
export function normalizeIsbn(raw: string): string {
  return raw.replace(/[^0-9Xx]/g, "").toUpperCase();
}

/** True for a well-formed ISBN-13 or ISBN-10, check digit included. */
export function isValidIsbn(raw: string): boolean {
  const s = normalizeIsbn(raw);
  if (/^\d{13}$/.test(s)) {
    let sum = 0;
    for (let i = 0; i < 13; i++) sum += Number(s.charAt(i)) * (i % 2 === 0 ? 1 : 3);
    return sum % 10 === 0;
  }
  if (/^\d{9}[\dX]$/.test(s)) {
    let sum = 0;
    for (let i = 0; i < 10; i++) {
      const c = s.charAt(i);
      sum += (c === "X" ? 10 : Number(c)) * (10 - i);
    }
    return sum % 11 === 0;
  }
  return false;
}
