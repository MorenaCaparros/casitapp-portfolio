import * as WebBrowser from 'expo-web-browser';

const SITE = 'https://morenacaparros.github.io/casitapp-web';

/** Páginas públicas (las tiendas exigen que la política también se pueda abrir desde la app). */
export const PRIVACY_URL = `${SITE}/privacidad.html`;
export const DELETE_ACCOUNT_URL = `${SITE}/borrar-cuenta.html`;

export function openPage(url: string) {
  void WebBrowser.openBrowserAsync(url);
}
