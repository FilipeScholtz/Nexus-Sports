import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Avatar from '../../components/Avatar';
import { api, fonteFoto } from '../../lib/api';
import { IconeEsporte } from '../../lib/esportes';
import { formatarQuando } from '../../lib/formato';
import { cores, estilos } from '../../lib/tema';

// Intervalo de atualização da lista enquanto a aba está aberta.
const INTERVALO_MS = 5000;

// Junta conversas privadas e chats de grupo numa lista única, da mais recente para a mais antiga.
function juntarConversas(privadas, grupos) {
  const itens = [
    ...privadas.map((c) => ({
      chave: `u${c.contato.id}`,
      titulo: c.contato.nome,
      previa: `${c.ultima.minha ? 'Você: ' : ''}${c.ultima.texto}`,
      criado_em: c.ultima.criado_em,
      nao_lidas: c.nao_lidas,
      rota: `/conversa/${c.contato.id}`,
      imagem: <Avatar nome={c.contato.nome} foto={c.contato.foto} tamanho={50} />,
    })),
    ...grupos.map((c) => ({
      chave: `g${c.grupo.id}`,
      titulo: c.grupo.nome,
      previa: `${c.ultima.minha ? 'Você' : c.ultima.autor.split(' ')[0]}: ${c.ultima.texto}`,
      criado_em: c.ultima.criado_em,
      nao_lidas: c.nao_lidas,
      rota: `/grupos/chat/${c.grupo.id}`,
      cancelado: c.grupo.cancelado,
      imagem: c.grupo.foto ? (
        <Image source={fonteFoto(c.grupo.foto)} style={{ width: 50, height: 50, borderRadius: 25 }} />
      ) : (
        <View style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: '#FFF4EC', alignItems: 'center', justifyContent: 'center' }}>
          <IconeEsporte nome={c.grupo.modalidade} size={26} color={cores.primaria} />
        </View>
      ),
    })),
  ];
  return itens.sort((a, b) => b.criado_em.localeCompare(a.criado_em));
}

// Conversas privadas e chats de grupo (RF13).
export default function Mensagens() {
  const [conversas, setConversas] = useState(null);
  const [erro, setErro] = useState('');

  const carregar = useCallback(() => {
    Promise.all([api('GET', '/conversas'), api('GET', '/conversas/grupos')])
      .then(([privadas, grupos]) => { setConversas(juntarConversas(privadas, grupos)); setErro(''); })
      .catch((e) => setErro(e.message));
  }, []);

  useFocusEffect(
    useCallback(() => {
      carregar();
      const timer = setInterval(carregar, INTERVALO_MS);
      return () => clearInterval(timer);
    }, [carregar])
  );

  return (
    <SafeAreaView style={estilos.telaTopo} edges={['top']}>
      <Text style={estilos.cabecalho}>Mensagens</Text>
      {!!erro && <Text style={[estilos.erro, { marginHorizontal: 16 }]}>{erro}</Text>}

      {conversas === null ? (
        !erro && <ActivityIndicator style={{ marginTop: 16 }} color={cores.primaria} />
      ) : (
        <FlatList
          data={conversas}
          keyExtractor={(c) => c.chave}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 32, paddingHorizontal: 24 }}>
              <Ionicons name="chatbubbles-outline" size={48} color={cores.primaria} />
              <Text style={[estilos.rotulo, { marginTop: 12, textAlign: 'center' }]}>Nenhuma conversa ainda</Text>
              <Text style={{ color: cores.textoSuave, textAlign: 'center' }}>
                Abra o perfil de um praticante e toque em "Enviar mensagem", ou use o chat de um grupo em que você participa.
              </Text>
            </View>
          }
          renderItem={({ item: c }) => {
            const temNovas = c.nao_lidas > 0;
            return (
              <Pressable
                onPress={() => router.push(c.rota)}
                accessibilityRole="button"
                accessibilityLabel={`Conversa ${c.titulo}${temNovas ? `, ${c.nao_lidas} não lidas` : ''}`}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  paddingVertical: 12,
                  borderBottomWidth: 1,
                  borderColor: cores.borda,
                  backgroundColor: pressed ? '#FFF4EC' : 'transparent',
                  opacity: c.cancelado ? 0.6 : 1,
                })}
              >
                {c.imagem}
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ flex: 1, fontSize: 16, fontWeight: '700', color: cores.texto }} numberOfLines={1}>
                      {c.titulo}{c.cancelado ? ' (cancelado)' : ''}
                    </Text>
                    <Text style={{ fontSize: 12, color: temNovas ? cores.primaria : cores.textoSuave, fontWeight: temNovas ? '700' : '400' }}>
                      {formatarQuando(c.criado_em)}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
                    <Text
                      style={{ flex: 1, fontSize: 14, color: temNovas ? cores.texto : cores.textoSuave, fontWeight: temNovas ? '600' : '400' }}
                      numberOfLines={1}
                    >
                      {c.previa}
                    </Text>
                    {temNovas && (
                      <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: cores.primaria, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>{c.nao_lidas}</Text>
                      </View>
                    )}
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}
