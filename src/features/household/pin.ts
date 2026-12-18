/** El PIN son de 4 a 6 números (la base lo exige igual; acá se valida antes de llamar). */
export function isValidPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}
