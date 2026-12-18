import { supabase } from '@/lib/supabase';
import type { Task, TaskInput } from '@/features/tasks/model';

export async function fetchTasks(householdId: string): Promise<Task[]> {
  const { data, error } = await supabase
    .from('tasks')
    .select('*')
    .eq('household_id', householdId)
    .order('active', { ascending: false })
    .order('name');
  if (error) throw error;
  return data;
}

export async function fetchTask(taskId: string): Promise<Task | null> {
  const { data, error } = await supabase.from('tasks').select('*').eq('id', taskId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function createTask(householdId: string, input: TaskInput) {
  const { error } = await supabase.from('tasks').insert({ household_id: householdId, ...input });
  if (error) throw error;
}

export async function updateTask(taskId: string, input: TaskInput) {
  const { error } = await supabase.from('tasks').update(input).eq('id', taskId);
  if (error) throw error;
}

export async function deleteTask(taskId: string) {
  const { error } = await supabase.from('tasks').delete().eq('id', taskId);
  if (error) throw error;
}
