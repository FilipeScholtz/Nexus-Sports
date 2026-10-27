import { useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Avatar from '../../components/Avatar';
import BalaoMensagem from '../../components/BalaoMensagem';
import BarraMensagem from '../../components/BarraMensagem';
import { useChat } from '../../lib/chat';
import { cores, estilos } from '../../lib/tema';

// Conversa privada com um praticante (RF13).
export default function Conversa() {
  const { id } = useLocalSearchParams();
  const [contato, setContato] = useState(null);
  const [podeEnviar, setPodeEnviar] = useState(true);
  const chat = useChat(`/mensagens/${id}`, (r) => {
    setContato(r.contato);
    setPodeEnviar(r.pode_enviar);
  });

  return (
    <SafeAreaView style={estilos.telaTopo} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderColor: cores.borda, backgroundColor: cores.superficie }}>
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Voltar">
            <Ionicons name="chevron-back" size={26} color={cores.primaria} />
          </Pressable>
          {contato && (
            <Pressable
              onPress={() => router.push(`/usuarios/${contato.id}`)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}
              accessibilityLabel={`Ver perfil de ${contato.nome}`}
            >
              <Avatar nome={contato.nome} foto={contato.foto} tamanho={38} />
              <Text style={{ fontSize: 17, fontWeight: '700', color: cores.texto }} numberOfLines={1}>{contato.nome}</Text>
            </Pressable>
          )}
        </View>

        {!contato && !chat.erro ? (
          <ActivityIndicator style={{ flex: 1 }} color={cores.primaria} />
        ) : (
          <FlatList
            style={{ flex: 1 }}
            data={[...chat.mensagens].reverse()}
            inverted
            keyExtractor={(m) => String(m.id)}
            contentContainerStyle={{ padding: 12, flexGrow: 1 }}
            ListFooterComponent={
              chat.mensagens.length === 0 && contato ? (
                <Text style={{ color: cores.textoSuave, textAlign: 'center', marginBottom: 16 }}>
                  Diga oi para {contato.nome} e combinem o próximo jogo!
                </Text>
              ) : null
            }
            renderItem={({ item }) => <BalaoMensagem mensagem={item} />}
          />
        )}

        {!!chat.erro && <Text style={[estilos.erro, { marginHorizontal: 12, marginBottom: 4 }]}>{chat.erro}</Text>}

        {podeEnviar ? (
          <BarraMensagem valor={chat.texto} aoMudar={chat.setTexto} aoEnviar={chat.enviar} enviando={chat.enviando} />
        ) : (
          <Text style={{ color: cores.textoSuave, textAlign: 'center', padding: 16, borderTopWidth: 1, borderColor: cores.borda }}>
            Vocês não podem conversar no momento.
          </Text>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
