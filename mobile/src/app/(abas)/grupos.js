// Provisória: criação e entrada em grupos (RF07, RF08) vem na próxima entrega.
import { Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { cores, estilos } from '../../lib/tema';

export default function Grupos() {
  return (
    <SafeAreaView style={estilos.telaTopo} edges={['top']}>
      <Text style={estilos.cabecalho}>Grupos</Text>
      <Text style={{ paddingHorizontal: 16, color: cores.textoSuave }}>Em breve.</Text>
    </SafeAreaView>
  );
}
