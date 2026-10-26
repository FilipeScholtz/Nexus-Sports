import * as SecureStore from 'expo-secure-store';

const BASE = process.env.EXPO_PUBLIC_API_URL;

// Chamado quando a API recusa o token (expirado após 2 h); o AuthProvider registra o logout.
let aoExpirar = () => {};
export const definirAoExpirar = (fn) => { aoExpirar = fn; };

export const salvarToken = (t) => SecureStore.setItemAsync('token', t);
export const lerToken = () => SecureStore.getItemAsync('token');
export const apagarToken = () => SecureStore.deleteItemAsync('token');

export async function api(metodo, caminho, corpo) {
  const token = await lerToken();
  let r;
  try {
    r = await fetch(BASE + caminho, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
  } catch {
    throw new Error('Sem conexão com o servidor. Verifique se o celular está no mesmo Wi-Fi.');
  }
  const dados = await r.json().catch(() => ({}));
  if (r.status === 401 && token) aoExpirar();
  if (!r.ok) throw new Error(dados.erro || `Erro ${r.status}`);
  return dados;
}
