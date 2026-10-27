// Provisória: lista de praticantes próximos (RF06, RF09, RF10) vem na próxima entrega.
import { Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { cores, estilos } from '../../lib/tema';

export default function Praticantes() {
  return (
    <SafeAreaView style={estilos.telaTopo} edges={['top']}>
      <Text style={estilos.cabecalho}>Praticantes próximos</Text>
      <Text style={{ paddingHorizontal: 16, color: cores.textoSuave }}>Em breve.</Text>
    </SafeAreaView>
  );
}
