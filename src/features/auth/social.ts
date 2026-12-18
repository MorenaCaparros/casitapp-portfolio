import { requireOptionalNativeModule } from 'expo';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { OAUTH_REDIRECT, parseRecoveryLink } from '@/features/auth/recovery';
import { supabase } from '@/lib/supabase';

export type Providers = { google: boolean; apple: boolean };
export type SocialResult = 'done' | 'cancelled';

type AppleAuth = typeof import('expo-apple-authentication');

/** "Iniciar sesión con Apple": solo en iPhone y si el build instalado trae el módulo. */
export function loadAppleAuth(): AppleAuth | null {
  if (Platform.OS !== 'ios' || !requireOptionalNativeModule('ExpoAppleAuthentication')) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-apple-authentication') as AppleAuth;
}

/** Qué proveedores están activados en Supabase: los botones aparecen solos al configurarlos. */
export async function fetchProviders(): Promise<Providers> {
  const response = await fetch(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
    headers: { apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '' },
  });
  if (!response.ok) throw new Error(`auth settings ${response.status}`);
  const body = (await response.json()) as { external?: Partial<Providers> };
  return { google: !!body.external?.google, apple: !!body.external?.apple };
}

let browserOpen = false;
/** Mientras se está entrando con Google, el código lo canjea quien abrió el navegador. */
export const isSigningInWithBrowser = () => browserOpen;

/** Google en el navegador del celular; vuelve a la app con un código que solo este celular puede canjear. */
export async function signInWithGoogle(): Promise<SocialResult> {
  browserOpen = true;
  try {
    return await googleFlow();
  } finally {
    browserOpen = false;
  }
}

async function googleFlow(): Promise<SocialResult> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: OAUTH_REDIRECT,
      skipBrowserRedirect: true,
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw error;
  const result = await WebBrowser.openAuthSessionAsync(data.url, OAUTH_REDIRECT);
  if (result.type !== 'success') return 'cancelled';
  const link = parseRecoveryLink(result.url);
  if (link?.kind !== 'code') {
    if (link?.code === 'access_denied') return 'cancelled';
    throw new Error(link?.code ?? 'oauth_no_code');
  }
  const exchange = await supabase.auth.exchangeCodeForSession(link.code);
  if (exchange.error) throw exchange.error;
  return 'done';
}

export async function signInWithApple(): Promise<SocialResult> {
  const apple = loadAppleAuth();
  if (!apple) return 'cancelled';
  // El nonce ata la respuesta de Apple a este pedido: Apple recibe el resumen y Supabase el original.
  const nonce = Crypto.randomUUID();
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
  let token: string | null;
  try {
    const credential = await apple.signInAsync({
      requestedScopes: [
        apple.AppleAuthenticationScope.FULL_NAME,
        apple.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashed,
    });
    token = credential.identityToken;
  } catch (error) {
    if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') return 'cancelled';
    throw error;
  }
  if (!token) throw new Error('apple_no_token');
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token, nonce });
  if (error) throw error;
  return 'done';
}
