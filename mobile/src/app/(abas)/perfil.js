import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { IconeEsporte } from '../../lib/esportes';
import { cores, estilos } from '../../lib/tema';

const cartao = { backgroundColor: cores.superficie, borderWidth: 1, borderColor: cores.borda, borderRadius: 12, padding: 16, marginBottom: 16 };

export default function Perfil() {
  const { usuario, recarregar, sair } = useAuth();
  const [erro, setErro] = useState('');

  // Revogar apaga a posição aproximada guardada no servidor (RN03).
  const revogar = () =>
    Alert.alert('Desativar localização?', 'Sua posição guardada será apagada e você deixará de ver praticantes próximos.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Desativar',
        style: 'destructive',
        onPress: async () => {
          try {
            await api('PUT', '/me/localizacao', { consentimento: false });
            await recarregar();
          } catch (e) {
            setErro(e.message);
          }
        },
      },
    ]);

  return (
    <SafeAreaView style={estilos.telaTopo} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Text style={[estilos.titulo, { marginBottom: 0 }]}>{usuario.nome}</Text>
        <Text style={estilos.subtitulo}>{usuario.email}</Text>

        <View style={cartao}>
          <Text style={estilos.rotulo}>Meus esportes</Text>
          {usuario.modalidades.length === 0 ? (
            <Text style={{ color: cores.textoSuave }}>Nenhum esporte selecionado.</Text>
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {usuario.modalidades.map((m) => (
                <View key={m.id} style={[estilos.chip, { marginRight: 0 }]}>
                  <IconeEsporte nome={m.nome} size={16} color={cores.primaria} />
                  <Text style={estilos.chipTexto}>{m.nome}</Text>
                </View>
              ))}
            </View>
          )}
          <Pressable onPress={() => router.push('/esportes?editar=1')} style={estilos.botaoSecundario}>
            <Text style={estilos.botaoSecundarioTexto}>Editar esportes</Text>
          </Pressable>
        </View>

        <View style={cartao}>
          <Text style={estilos.rotulo}>Localização</Text>
          <Text style={{ color: cores.textoSuave }}>
            {usuario.compartilha_localizacao
              ? 'Ativada: guardamos apenas sua posição aproximada (cerca de 500 m).'
              : 'Desativada: você não aparece para outros praticantes.'}
          </Text>
          {usuario.compartilha_localizacao ? (
            <Pressable onPress={revogar} style={[estilos.botaoSecundario, { borderColor: cores.erro }]}>
              <Text style={[estilos.botaoSecundarioTexto, { color: cores.erro }]}>Desativar localização</Text>
            </Pressable>
          ) : (
            <Pressable onPress={() => router.push('/consentimento?editar=1')} style={estilos.botaoSecundario}>
              <Text style={estilos.botaoSecundarioTexto}>Ativar localização</Text>
            </Pressable>
          )}
        </View>

        {!!erro && <Text style={estilos.erro}>{erro}</Text>}

        <Pressable
          onPress={async () => { await sair(); router.replace('/login'); }}
          style={({ pressed }) => [estilos.botao, pressed && estilos.botaoPressionado]}
        >
          <Text style={estilos.botaoTexto}>Sair</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
