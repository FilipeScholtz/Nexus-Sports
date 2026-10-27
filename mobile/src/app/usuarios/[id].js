import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Avatar from '../../components/Avatar';
import ModalDenuncia from '../../components/ModalDenuncia';
import OpcoesPraticante from '../../components/OpcoesPraticante';
import { api } from '../../lib/api';
import { IconeEsporte } from '../../lib/esportes';
import { cores, estilos } from '../../lib/tema';

// Perfil de outro praticante (RF14). Perfil privado mostra apenas o nome.
export default function PerfilUsuario() {
  const { id } = useLocalSearchParams();
  const [pessoa, setPessoa] = useState(null);
  const [erro, setErro] = useState('');
  const [opcoesAbertas, setOpcoesAbertas] = useState(false);
  const [denunciando, setDenunciando] = useState(null);

  useFocusEffect(
    useCallback(() => {
      api('GET', `/usuarios/${id}`).then(setPessoa).catch((e) => setErro(e.message));
    }, [id])
  );

  async function bloquear() {
    await api('POST', '/bloqueios', { usuario_id: pessoa.id });
    router.back();
  }

  return (
    <SafeAreaView style={estilos.telaTopo}>
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
          <Ionicons name="chevron-back" size={22} color={cores.primaria} />
          <Text style={{ color: cores.primaria, fontSize: 16, fontWeight: '600' }}>Voltar</Text>
        </Pressable>

        {!pessoa ? (
          erro ? <Text style={estilos.erro}>{erro}</Text> : <ActivityIndicator color={cores.primaria} />
        ) : (
          <>
            <View style={{ alignItems: 'center', marginBottom: 20 }}>
              <Avatar nome={pessoa.nome} foto={pessoa.foto} tamanho={110} />
              <Text style={[estilos.titulo, { marginTop: 12, marginBottom: 2, textAlign: 'center' }]}>{pessoa.nome}</Text>
              {pessoa.distancia && (
                <Text style={{ color: cores.primaria, fontWeight: '600', fontSize: 15 }}>{pessoa.distancia}</Text>
              )}
            </View>

            {pessoa.perfil_publico ? (
              <>
                {!!pessoa.bio && (
                  <Text style={{ fontSize: 16, color: cores.texto, textAlign: 'center', marginBottom: 20, fontStyle: 'italic' }}>
                    “{pessoa.bio}”
                  </Text>
                )}
                {pessoa.modalidades.length > 0 && (
                  <View style={{ marginBottom: 20 }}>
                    <Text style={[estilos.rotulo, { textAlign: 'center' }]}>Esportes favoritos</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
                      {pessoa.modalidades.map((m) => (
                        <View key={m.id} style={[estilos.chip, { marginRight: 0 }]}>
                          <IconeEsporte nome={m.nome} size={16} color={cores.primaria} />
                          <Text style={estilos.chipTexto}>{m.nome}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                )}
              </>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 20 }}>
                <Ionicons name="lock-closed-outline" size={18} color={cores.textoSuave} />
                <Text style={{ color: cores.textoSuave, fontSize: 15 }}>Perfil privado</Text>
              </View>
            )}

            {pessoa.pode_conversar ? (
              <Pressable
                onPress={() => router.push(`/conversa/${pessoa.id}`)}
                style={({ pressed }) => [estilos.botao, pressed && estilos.botaoPressionado, { flexDirection: 'row', justifyContent: 'center', gap: 8 }]}
              >
                <Ionicons name="chatbubble-ellipses-outline" size={20} color="#FFFFFF" />
                <Text style={estilos.botaoTexto}>Enviar mensagem</Text>
              </Pressable>
            ) : (
              <Text style={{ color: cores.textoSuave, textAlign: 'center', fontSize: 14 }}>
                Para conversar, vocês precisam estar próximos (com a localização ativada) ou participar de um mesmo grupo.
              </Text>
            )}

            <Pressable onPress={() => setOpcoesAbertas(true)} style={{ marginTop: 24, alignSelf: 'center' }} hitSlop={10}>
              <Text style={{ color: cores.textoSuave, fontWeight: '600' }}>Denunciar ou bloquear</Text>
            </Pressable>
          </>
        )}
      </ScrollView>

      <OpcoesPraticante
        pessoa={opcoesAbertas ? { ...pessoa, distancia: pessoa?.distancia || '' } : null}
        aoFechar={() => setOpcoesAbertas(false)}
        aoDenunciar={setDenunciando}
        aoBloquear={bloquear}
      />
      <ModalDenuncia pessoa={denunciando} aoFechar={() => setDenunciando(null)} />
    </SafeAreaView>
  );
}
