/**
 * Exact integer-scaled decimal arithmetic for monetary values (scale = 100 minor units).
 * Prevents IEEE-754 floating-point drift across balances, cash flows, and net worth.
 */

const SCALE = 100;

export function toMinor(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * SCALE);
}

export function fromMinor(minor: number): number {
  if (!Number.isFinite(minor)) return 0;
  return Math.trunc(minor) / SCALE;
}

export function roundMoney(value: number): number {
  return fromMinor(toMinor(value));
}

export function addMoney(a: number, b: number): number {
  return fromMinor(toMinor(a) + toMinor(b));
}

export function subMoney(a: number, b: number): number {
  return fromMinor(toMinor(a) - toMinor(b));
}

export function sumMoney(values: number[]): number {
  let acc = 0;
  for (let i = 0; i < values.length; i++) {
    acc += toMinor(values[i]);
  }
  return fromMinor(acc);
}

export function mulRate(amount: number, rate: number): number {
  if (!Number.isFinite(amount) || !Number.isFinite(rate)) return 0;
  const minor = toMinor(amount);
  const scaledRate = Math.round(rate * 1_000_000);
  const resultMinor = Math.round((minor * scaledRate) / 1_000_000);
  return fromMinor(resultMinor);
}

export function clampZero(value: number): number {
  return Math.max(0, roundMoney(value));
}

export function percentOf(part: number, total: number): number {
  const t = toMinor(total);
  if (t <= 0) return 0;
  const p = toMinor(part);
  return Math.round((p / t) * 1000) / 10;
}
