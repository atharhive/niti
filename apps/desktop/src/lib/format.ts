/**
 * Indian formatting for money and dates: lakh/crore grouping, DD/MM/YYYY.
 * Mirrors services/agent/niti/formatting.py exactly (ADR: same rules both sides).
 */

export function formatInr(amount: number): string {
  const digits = Math.floor(Math.abs(amount)).toString();
  if (digits.length <= 3) return digits;
  const head = digits.slice(0, -3);
  const tail = digits.slice(-3);
  const groups: string[] = [];
  let rest = head;
  while (rest.length > 2) {
    groups.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest.length > 0) groups.unshift(rest);
  return [...groups, tail].join(",");
}

export function formatDateIN(value: Date | string): string {
  const d = typeof value === "string" ? new Date(value) : value;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
}
