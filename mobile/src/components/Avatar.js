import { Text, View } from 'react-native';
import { cores } from '../lib/tema';

const iniciais = (nome) =>
  nome.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

// Círculo com as iniciais do nome (o app não usa fotos de perfil).
export default function Avatar({ nome, tamanho = 44 }) {
  return (
    <View
      style={{
        width: tamanho,
        height: tamanho,
        borderRadius: tamanho / 2,
        backgroundColor: '#FFF4EC',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: cores.primaria, fontWeight: '700', fontSize: tamanho * 0.36 }}>{iniciais(nome)}</Text>
    </View>
  );
}
