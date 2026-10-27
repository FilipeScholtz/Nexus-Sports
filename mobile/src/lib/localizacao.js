import * as Location from 'expo-location';

// Centro usado quando não há consentimento ou permissão: Redenção, Porto Alegre.
export const CENTRO_PADRAO = { lat: -30.0346, lng: -51.2177 };

// Pede a permissão do sistema (se ainda não concedida) e devolve a posição atual,
// ou null se o usuário negar. A posição exata nunca é gravada pelo servidor (RN02).
export async function obterPosicao() {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') return null;
  const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return { lat: coords.latitude, lng: coords.longitude };
}
