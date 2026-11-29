import * as SecureStore from 'expo-secure-store';

export const marcar = (chave, usuarioId) => SecureStore.setItemAsync(`${chave}_${usuarioId}`, '1');

export const foiMarcado = async (chave, usuarioId) =>
  (await SecureStore.getItemAsync(`${chave}_${usuarioId}`)) === '1';
