import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Avatar from '../../components/Avatar';
import { api } from '../../lib/api';
import { formatarQuando } from '../../lib/formato';
import { cores, estilos } from '../../lib/tema';

// Intervalo de atualização da lista enquanto a aba está aberta.
const INTERVALO_MS = 5000;

// Lista de conversas privadas (RF13).
export default function Mensagens() {
  const [conversas, setConversas] = useState(null);
  const [erro, setErro] = useState('');

  const carregar = useCallback(() => {
    api('GET', '/conversas')
      .then((c) => { setConversas(c); setErro(''); })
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
          keyExtractor={(c) => String(c.contato.id)}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 32, paddingHorizontal: 24 }}>
              <Ionicons name="chatbubbles-outline" size={48} color={cores.primaria} />
              <Text style={[estilos.rotulo, { marginTop: 12, textAlign: 'center' }]}>Nenhuma conversa ainda</Text>
              <Text style={{ color: cores.textoSuave, textAlign: 'center' }}>
                Abra o perfil de um praticante próximo ou de alguém do seu grupo e toque em "Enviar mensagem".
              </Text>
            </View>
          }
          renderItem={({ item: c }) => {
            const temNovas = c.nao_lidas > 0;
            return (
              <Pressable
                onPress={() => router.push(`/conversa/${c.contato.id}`)}
                accessibilityRole="button"
                accessibilityLabel={`Conversa com ${c.contato.nome}${temNovas ? `, ${c.nao_lidas} não lidas` : ''}`}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  paddingVertical: 12,
                  borderBottomWidth: 1,
                  borderColor: cores.borda,
                  backgroundColor: pressed ? '#FFF4EC' : 'transparent',
                })}
              >
                <Avatar nome={c.contato.nome} foto={c.contato.foto} tamanho={50} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ flex: 1, fontSize: 16, fontWeight: '700', color: cores.texto }} numberOfLines={1}>
                      {c.contato.nome}
                    </Text>
                    <Text style={{ fontSize: 12, color: temNovas ? cores.primaria : cores.textoSuave, fontWeight: temNovas ? '700' : '400' }}>
                      {formatarQuando(c.ultima.criado_em)}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
                    <Text
                      style={{ flex: 1, fontSize: 14, color: temNovas ? cores.texto : cores.textoSuave, fontWeight: temNovas ? '600' : '400' }}
                      numberOfLines={1}
                    >
                      {c.ultima.minha ? 'Você: ' : ''}{c.ultima.texto}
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
