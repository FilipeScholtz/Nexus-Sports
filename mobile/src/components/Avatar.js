import { Image, Text, View } from 'react-native';
import { fonteFoto } from '../lib/api';
import { cores } from '../lib/tema';

const iniciais = (nome) =>
  nome.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

// Foto de perfil em círculo; sem foto (ou perfil privado), mostra as iniciais do nome.
export default function Avatar({ nome, foto, tamanho = 44 }) {
  const forma = { width: tamanho, height: tamanho, borderRadius: tamanho / 2 };
  if (foto) return <Image source={fonteFoto(foto)} style={forma} />;
  return (
    <View style={[forma, { backgroundColor: '#FFF4EC', alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ color: cores.primaria, fontWeight: '700', fontSize: tamanho * 0.36 }}>{iniciais(nome)}</Text>
    </View>
  );
}
