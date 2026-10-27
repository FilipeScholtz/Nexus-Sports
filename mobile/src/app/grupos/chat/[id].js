import { useState } from 'react';
import { ActivityIndicator, FlatList, Image, KeyboardAvoidingView, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import BalaoMensagem from '../../../components/BalaoMensagem';
import BarraMensagem from '../../../components/BarraMensagem';
import { fonteFoto } from '../../../lib/api';
import { useChat } from '../../../lib/chat';
import { cores, estilos } from '../../../lib/tema';

// Chat do grupo, aberto a todos os participantes (RF13). Grupo cancelado: só leitura.
export default function ChatGrupo() {
  const { id } = useLocalSearchParams();
  const [grupo, setGrupo] = useState(null);
  const [podeEnviar, setPodeEnviar] = useState(true);
  const chat = useChat(`/grupos/${id}/mensagens`, (r) => {
    setGrupo(r.grupo);
    setPodeEnviar(r.pode_enviar);
  });

  return (
    <SafeAreaView style={estilos.telaTopo} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderColor: cores.borda, backgroundColor: cores.superficie }}>
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Voltar">
            <Ionicons name="chevron-back" size={26} color={cores.primaria} />
          </Pressable>
          {grupo && (
            <Pressable
              onPress={() => router.push(`/grupos/${grupo.id}`)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}
              accessibilityLabel={`Ver detalhes do grupo ${grupo.nome}`}
            >
              {grupo.foto ? (
                <Image source={fonteFoto(grupo.foto)} style={{ width: 38, height: 38, borderRadius: 19 }} />
              ) : (
                <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#FFF4EC', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="people" size={20} color={cores.primaria} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 17, fontWeight: '700', color: cores.texto }} numberOfLines={1}>{grupo.nome}</Text>
                <Text style={{ fontSize: 12, color: cores.textoSuave }}>Chat do grupo · toque para ver detalhes</Text>
              </View>
            </Pressable>
          )}
        </View>

        {!grupo && !chat.erro ? (
          <ActivityIndicator style={{ flex: 1 }} color={cores.primaria} />
        ) : (
          <FlatList
            style={{ flex: 1 }}
            data={[...chat.mensagens].reverse()}
            inverted
            keyExtractor={(m) => String(m.id)}
            contentContainerStyle={{ padding: 12, flexGrow: 1 }}
            ListFooterComponent={
              chat.mensagens.length === 0 && grupo ? (
                <Text style={{ color: cores.textoSuave, textAlign: 'center', marginBottom: 16 }}>
                  Nenhuma mensagem ainda. Combine com o grupo: horário, quem leva o quê, ponto de encontro...
                </Text>
              ) : null
            }
            renderItem={({ item }) => <BalaoMensagem mensagem={item} mostrarAutor />}
          />
        )}

        {!!chat.erro && <Text style={[estilos.erro, { marginHorizontal: 12, marginBottom: 4 }]}>{chat.erro}</Text>}

        {podeEnviar ? (
          <BarraMensagem valor={chat.texto} aoMudar={chat.setTexto} aoEnviar={chat.enviar} enviando={chat.enviando} />
        ) : (
          <Text style={{ color: cores.textoSuave, textAlign: 'center', padding: 16, borderTopWidth: 1, borderColor: cores.borda }}>
            Grupo cancelado: o chat está disponível apenas para leitura.
          </Text>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
