import { OAUTH_REDIRECT, RESET_REDIRECT, type RecoveryLink } from '@/features/auth/recovery';
import { disablePush } from '@/features/notifications/push';
import { supabase } from '@/lib/supabase';

export async function signIn(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
  return data;
}

/** Devuelve `session: null` si el proyecto exige confirmar el email antes de entrar. */
export async function signUp(email: string, password: string) {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    // Si el proyecto exige confirmar el email, el enlace del mail vuelve a la app.
    options: { emailRedirectTo: OAUTH_REDIRECT },
  });
  if (error) throw error;
  return data;
}

export async function signOut() {
  // Antes de salir: este celular no tiene que seguir recibiendo los avisos de esta cuenta.
  await disablePush();
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

/** Manda el mail para elegir una contraseña nueva. Por privacidad no dice si el email existe. */
export async function requestPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: RESET_REDIRECT,
  });
  if (error) throw error;
}

/** Canjea el código que trae un enlace del mail (recuperar contraseña o confirmar la cuenta). */
export async function startRecoverySession(link: Extract<RecoveryLink, { kind: 'code' }>) {
  const { error } = await supabase.auth.exchangeCodeForSession(link.code);
  if (error) throw error;
}

export async function updatePassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}
