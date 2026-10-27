import { Text, View } from 'react-native';
import { estilos } from '../lib/tema';
import Chip from './Chip';

// Raios oferecidos ao usuário; o máximo de 20 km segue a RN07.
const RAIOS_KM = [2, 5, 10, 20];

export default function SeletorRaio({ raioKm, onChange }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10 }}>
      <Text style={[estilos.chipTexto, { marginRight: 8 }]}>Raio:</Text>
      {RAIOS_KM.map((r) => (
        <Chip key={r} texto={`${r} km`} ativo={raioKm === r} onPress={() => onChange(r)} />
      ))}
    </View>
  );
}
