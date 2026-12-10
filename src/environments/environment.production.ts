/**
 * La compilación de producción sigue en modo demostración mientras Supabase no esté conectado.
 * No debe interpretarse como un sistema de autenticación real.
 */
export const environment = {
  production: true,
  demoMode: true,
  appName: 'Hendrix POS',
  supabaseUrl: '',
  supabaseAnonKey: '',
};
