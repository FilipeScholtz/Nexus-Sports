const RAIO_TERRA_M = 6371000;
const toRad = (g) => (g * Math.PI) / 180;

export function haversine(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * RAIO_TERRA_M * Math.asin(Math.sqrt(a));
}

export const PASSO_GRADE = 0.005;

export function aproximar(valor) {
  return Math.round(valor / PASSO_GRADE) * PASSO_GRADE;
}

export function aproximarCoordenada(lat, lng) {
  return {
    lat: Number(aproximar(lat).toFixed(6)),
    lng: Number(aproximar(lng).toFixed(6)),
  };
}

export function faixaDistancia(metros) {
  if (metros < 1000) return 'menos de 1 km';
  if (metros < 2000) return '1 a 2 km';
  if (metros < 5000) return '2 a 5 km';
  return 'mais de 5 km';
}

export function validarCoordenada(lat, lng) {
  return (
    Number.isFinite(lat) && Number.isFinite(lng) &&
    lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180
  );
}
