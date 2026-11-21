import * as SecureStore from 'expo-secure-store';

const BASE = process.env.EXPO_PUBLIC_API_URL;

// Chamado quando a API recusa o token (expirado após 2 h); o AuthProvider registra o logout.
let aoExpirar = () => {};
export const definirAoExpirar = (fn) => { aoExpirar = fn; };

// O token fica também em memória para evitar ler o armazenamento seguro a cada requisição.
let tokenAtual = null;

export async function salvarToken(t) {
  tokenAtual = t;
  await SecureStore.setItemAsync('token', t);
}

export async function lerToken() {
  if (tokenAtual === null) tokenAtual = await SecureStore.getItemAsync('token');
  return tokenAtual;
}

export async function apagarToken() {
  tokenAtual = null;
  await SecureStore.deleteItemAsync('token');
}

// Fonte para <Image> de uma foto do servidor (nome aleatório informado pela API).
export const fonteFoto = (arquivo) => (arquivo ? { uri: `${BASE}/fotos/${arquivo}` } : null);

// Requisições que passam deste tempo provavelmente encontraram o servidor "dormindo"
// (hospedagem gratuita); o app avisa o usuário em vez de parecer travado.
const TEMPO_LENTO_MS = 5000;
let requisicoesLentas = 0;
let aoMudarDemora = () => {};
export const definirAoMudarDemora = (fn) => { aoMudarDemora = fn; };

export async function api(metodo, caminho, corpo) {
  const token = await lerToken();
  let lenta = false;
  const timer = setTimeout(() => {
    lenta = true;
    requisicoesLentas += 1;
    aoMudarDemora(true);
  }, TEMPO_LENTO_MS);
  let r;
  try {
    r = await fetch(BASE + caminho, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
  } catch {
    throw new Error('Sem conexão com o servidor. Verifique sua internet e tente novamente.');
  } finally {
    clearTimeout(timer);
    if (lenta) {
      requisicoesLentas -= 1;
      aoMudarDemora(requisicoesLentas > 0);
    }
  }
  const dados = await r.json().catch(() => ({}));
  if (r.status === 401 && token) aoExpirar();
  if (!r.ok) throw new Error(dados.erro || `Erro ${r.status}`);
  return dados;
}
