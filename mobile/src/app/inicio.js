// Tela provisória: será substituída pelas abas (mapa, praticantes, grupos, perfil).
import { Pressable, Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { useAuth } from '../lib/auth';
import { estilos } from '../lib/tema';

export default function Inicio() {
  const { usuario, sair } = useAuth();
  if (!usuario) return <Redirect href="/login" />;

  return (
    <View style={estilos.tela}>
      <Text style={estilos.titulo}>Olá, {usuario.nome}!</Text>
      <Text style={estilos.subtitulo}>Login funcionando. As próximas telas vêm na próxima entrega.</Text>
      <Pressable
        onPress={async () => { await sair(); router.replace('/login'); }}
        style={({ pressed }) => [estilos.botao, pressed && estilos.botaoPressionado]}
      >
        <Text style={estilos.botaoTexto}>Sair</Text>
      </Pressable>
    </View>
  );
}
