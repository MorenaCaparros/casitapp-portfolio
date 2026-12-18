import { supabase } from '@/lib/supabase';

export async function setMyAnalytics(enabled: boolean) {
  const { error } = await supabase.rpc('set_my_analytics', { p_enabled: enabled });
  if (error) throw error;
}

/** Borra la cuenta (exigido por las tiendas). Si sos el único admin y quedan otras cuentas, la base lo rechaza. */
export async function deleteMyAccount() {
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
}
