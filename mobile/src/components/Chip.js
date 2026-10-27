import { Pressable, Text } from 'react-native';
import { IconeEsporte } from '../lib/esportes';
import { cores, estilos } from '../lib/tema';

// Botão em formato de pílula, com ícone de esporte opcional.
export default function Chip({ ativo, onPress, texto, esporte }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: ativo }}
      style={[estilos.chip, ativo && estilos.chipAtivo]}
    >
      {esporte && <IconeEsporte nome={esporte} size={16} color={ativo ? '#FFFFFF' : cores.textoSuave} />}
      <Text style={[estilos.chipTexto, ativo && estilos.chipTextoAtivo]}>{texto}</Text>
    </Pressable>
  );
}
