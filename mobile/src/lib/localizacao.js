import * as Location from 'expo-location';

export const CENTRO_PADRAO = { lat: -30.0346, lng: -51.2177 };

export async function obterPosicao() {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') return null;
  const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return { lat: coords.latitude, lng: coords.longitude };
}
