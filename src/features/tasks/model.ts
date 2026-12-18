import type { TaskCategory } from '@/features/categories/categories';
import type { Database } from '@/types/database';

type Enums = Database['public']['Enums'];
export type Task = Database['public']['Tables']['tasks']['Row'];
export type TaskEffort = Enums['task_effort'];
export type TaskKind = Enums['task_kind'];
export type TaskCadence = 'daily' | 'weekly';

export type TaskInput = {
  name: string;
  icon: string | null;
  effort: TaskEffort;
  points_per_time: number;
  kind: TaskKind;
  weekly_quantity: number | null;
  /** Solo libres: veces por persona y por semana (null = sin tope). */
  max_per_week: number | null;
  is_priority: boolean;
  rotation_enabled: boolean;
  active: boolean;
  category: TaskCategory;
  /** Diaria: se espera avanzar todos los días (cuenta para desbloquear las recompensas del día). */
  cadence: TaskCadence;
  /** Opcional: suma si se hace, pero no resta, no corta la racha ni cuenta para desbloquear. */
  is_optional: boolean;
};

/** Ajusta los campos según el tipo: las libres no tienen cantidad semanal y solo las asignadas rotan. */
export function normalizeTaskInput(input: TaskInput): TaskInput {
  return {
    ...input,
    name: input.name.trim(),
    icon: input.icon?.trim() || null,
    weekly_quantity: input.kind === 'free' ? null : (input.weekly_quantity ?? 1),
    rotation_enabled: input.kind === 'assigned' ? input.rotation_enabled : false,
    max_per_week: input.kind === 'free' ? input.max_per_week : null,
    // Las libres ya son opcionales por naturaleza y la frecuencia diaria no tiene sentido sin cantidad semanal.
    cadence: input.kind === 'free' ? 'weekly' : input.cadence,
    is_optional: input.kind === 'free' ? false : input.is_optional,
    // Una opcional no resta, así que no puede ser prioritaria (la prioritaria resta más).
    is_priority: input.is_optional && input.kind !== 'free' ? false : input.is_priority,
  };
}

export function validateTask(input: {
  name: string;
  points: string;
  quantity: string;
  kind: TaskKind;
  /** Vacío = sin tope. */
  maxPerWeek?: string;
  cadence?: TaskCadence;
}) {
  const errors: {
    name?: 'required';
    points?: 'invalidNumber';
    quantity?: 'invalidNumber' | 'dailyMin';
    maxPerWeek?: 'invalidNumber';
  } = {};
  if (!input.name.trim()) errors.name = 'required';
  if (!/^\d+$/.test(input.points.trim())) errors.points = 'invalidNumber';
  if (
    input.kind !== 'free' &&
    (!/^\d+$/.test(input.quantity.trim()) || Number(input.quantity) < 1)
  ) {
    errors.quantity = 'invalidNumber';
  } else if (input.kind !== 'free' && input.cadence === 'daily' && Number(input.quantity) < 7) {
    // Una tarea diaria necesita al menos una vez por día.
    errors.quantity = 'dailyMin';
  }
  const max = input.maxPerWeek?.trim() ?? '';
  if (input.kind === 'free' && max !== '' && (!/^\d+$/.test(max) || Number(max) < 1)) {
    errors.maxPerWeek = 'invalidNumber';
  }
  return errors;
}
