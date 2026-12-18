export type ConflictReason = 'conflict' | 'reviewAutoClosed' | 'reviewTaken';

/** El servidor ya no acepta la acción (por ejemplo la semana se cerró mientras no había conexión). */
export class ConflictError extends Error {
  readonly code = 'conflict';
  constructor(readonly reason: ConflictReason = 'conflict') {
    super(reason);
    this.name = 'ConflictError';
  }
}
