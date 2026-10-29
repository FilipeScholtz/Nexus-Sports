import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

// Ícone de cada modalidade (pelo nome cadastrado no back-end).
const ICONES = {
  Corrida: 'run',
  Futebol: 'soccer',
  'Vôlei': 'volleyball',
  'Tênis': 'tennis',
  Basquete: 'basketball',
  Ciclismo: 'bike',
  Skate: 'skateboarding',
  'Beach Tennis': 'racquetball',
};

export function IconeEsporte({ nome, size = 24, color }) {
  return <MaterialCommunityIcons name={ICONES[nome] || 'trophy-outline'} size={size} color={color} />;
}
