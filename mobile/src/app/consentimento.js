import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { obterPosicao } from '../lib/localizacao';
import { marcar } from '../lib/preferencias';
import { cores, estilos } from '../lib/tema';

const ITENS = [
  ['navigate-outline', 'Para que serve', 'Mostrar espaços esportivos e praticantes perto de você.'],
  ['grid-outline', 'Posição aproximada', 'Guardamos apenas uma posição aproximada (cerca de 500 m). A exata é descartada.'],
  ['eye-off-outline', 'O que os outros veem', 'Somente faixas de distância, como "1 a 2 km". Nunca sua posição.'],
  ['refresh-outline', 'Você decide', 'Pode desativar a qualquer momento no Perfil, e a posição guardada é apagada.'],
];

// Consentimento de localização (RF04, RN01): explicado antes de pedir a permissão do sistema.
export default function Consentimento() {
  const { usuario, recarregar } = useAuth();
  const { editar } = useLocalSearchParams();
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const concluir = async () => {
    await marcar('respondeuConsentimento', usuario.id);
    editar ? router.back() : router.replace('/');
  };

  async function permitir() {
    setErro('');
    setEnviando(true);
    try {
      const pos = await obterPosicao();
      if (!pos) {
        setErro('Permissão negada no celular. Você pode ativar depois no Perfil.');
        return;
      }
      await api('PUT', '/me/localizacao', { consentimento: true, ...pos });
      await recarregar();
      await concluir();
    } catch (e) {
      setErro(e.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <SafeAreaView style={estilos.telaTopo}>
      <ScrollView contentContainerStyle={{ padding: 24 }}>
        <Text style={estilos.titulo}>Compartilhar localização?</Text>
        <Text style={estilos.subtitulo}>Sua privacidade vem primeiro. Veja como funciona:</Text>

        {ITENS.map(([icone, titulo, texto]) => (
          <View key={titulo} style={{ flexDirection: 'row', gap: 14, marginBottom: 18 }}>
            <Ionicons name={icone} size={26} color={cores.primaria} />
            <View style={{ flex: 1 }}>
              <Text style={estilos.rotulo}>{titulo}</Text>
              <Text style={{ fontSize: 15, color: cores.textoSuave }}>{texto}</Text>
            </View>
          </View>
        ))}

        {!!erro && <Text style={estilos.erro}>{erro}</Text>}

        <Pressable
          onPress={permitir}
          disabled={enviando}
          style={({ pressed }) => [estilos.botao, pressed && estilos.botaoPressionado, enviando && estilos.botaoDesativado]}
        >
          <Text style={estilos.botaoTexto}>{enviando ? 'Obtendo posição...' : 'Permitir localização'}</Text>
        </Pressable>

        <Pressable onPress={concluir}>
          <Text style={estilos.link}>Agora não</Text>
        </Pressable>
        <Text style={{ fontSize: 13, color: cores.textoSuave, textAlign: 'center', marginTop: 8 }}>
          Sem a localização você ainda pode consultar os locais esportivos.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
