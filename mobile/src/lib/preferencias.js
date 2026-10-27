import * as SecureStore from 'expo-secure-store';

// Marcas guardadas no celular, por usuário, para não repetir telas já respondidas
// (ex.: "pulouEsportes", "respondeuConsentimento").
export const marcar = (chave, usuarioId) => SecureStore.setItemAsync(`${chave}_${usuarioId}`, '1');

export const foiMarcado = async (chave, usuarioId) =>
  (await SecureStore.getItemAsync(`${chave}_${usuarioId}`)) === '1';
