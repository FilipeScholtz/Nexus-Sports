import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Pressable, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Avatar from '../../components/Avatar';
import { api } from '../../lib/api';
import { formatarHora } from '../../lib/formato';
import { cores, estilos } from '../../lib/tema';

// Intervalo de busca por mensagens novas enquanto a conversa está aberta.
const INTERVALO_MS = 4000;

// Junta mensagens novas às atuais, sem duplicar (o envio e a busca periódica podem trazer a mesma).
const juntar = (atuais, novas) => {
  const porId = new Map(atuais.map((m) => [m.id, m]));
  novas.forEach((m) => porId.set(m.id, m));
  return [...porId.values()].sort((a, b) => a.id - b.id);
};

// Conversa privada com um praticante (RF13).
export default function Conversa() {
  const { id } = useLocalSearchParams();
  const [contato, setContato] = useState(null);
  const [podeEnviar, setPodeEnviar] = useState(true);
  const [mensagens, setMensagens] = useState([]);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const ultimoId = useRef(0);

  const buscar = useCallback(async () => {
    try {
      const r = await api('GET', `/mensagens/${id}?depois=${ultimoId.current}`);
      setContato(r.contato);
      setPodeEnviar(r.pode_enviar);
      if (r.mensagens.length) {
        ultimoId.current = r.mensagens[r.mensagens.length - 1].id;
        setMensagens((atuais) => juntar(atuais, r.mensagens));
      }
    } catch (e) {
      setErro(e.message);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      buscar();
      const timer = setInterval(buscar, INTERVALO_MS);
      return () => clearInterval(timer);
    }, [buscar])
  );

  async function enviar() {
    const conteudo = texto.trim();
    if (!conteudo) return;
    setErro('');
    setEnviando(true);
    try {
      const m = await api('POST', `/mensagens/${id}`, { texto: conteudo });
      setTexto('');
      setMensagens((atuais) => juntar(atuais, [m]));
    } catch (e) {
      setErro(e.message);
    } finally {
      setEnviando(false);
    }
  }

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

        {!contato && !erro ? (
          <ActivityIndicator style={{ flex: 1 }} color={cores.primaria} />
        ) : (
          <FlatList
            style={{ flex: 1 }}
            data={[...mensagens].reverse()}
            inverted
            keyExtractor={(m) => String(m.id)}
            contentContainerStyle={{ padding: 12, flexGrow: 1 }}
            ListFooterComponent={
              mensagens.length === 0 && contato ? (
                <Text style={{ color: cores.textoSuave, textAlign: 'center', marginBottom: 16 }}>
                  Diga oi para {contato.nome} e combinem o próximo jogo!
                </Text>
              ) : null
            }
            renderItem={({ item: m }) => (
              <View
                style={{
                  alignSelf: m.minha ? 'flex-end' : 'flex-start',
                  maxWidth: '80%',
                  backgroundColor: m.minha ? cores.primaria : cores.superficie,
                  borderWidth: m.minha ? 0 : 1,
                  borderColor: cores.borda,
                  borderRadius: 16,
                  borderBottomRightRadius: m.minha ? 4 : 16,
                  borderBottomLeftRadius: m.minha ? 16 : 4,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  marginVertical: 3,
                }}
              >
                <Text style={{ fontSize: 15, color: m.minha ? '#FFFFFF' : cores.texto }}>{m.texto}</Text>
                <Text style={{ fontSize: 11, marginTop: 2, alignSelf: 'flex-end', color: m.minha ? '#FFE8D6' : cores.textoSuave }}>
                  {formatarHora(m.criado_em)}
                </Text>
              </View>
            )}
          />
        )}

        {!!erro && <Text style={[estilos.erro, { marginHorizontal: 12, marginBottom: 4 }]}>{erro}</Text>}

        {podeEnviar ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10, borderTopWidth: 1, borderColor: cores.borda, backgroundColor: cores.superficie }}>
            <TextInput
              style={[estilos.campo, { flex: 1, marginBottom: 0, maxHeight: 120, paddingVertical: 10 }]}
              value={texto}
              onChangeText={setTexto}
              placeholder="Mensagem"
              placeholderTextColor={cores.textoSuave}
              multiline
              maxLength={1000}
            />
            <Pressable
              onPress={enviar}
              disabled={enviando || !texto.trim()}
              accessibilityLabel="Enviar"
              style={({ pressed }) => ({
                width: 46,
                height: 46,
                borderRadius: 23,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: pressed ? cores.primariaEscura : cores.primaria,
                opacity: enviando || !texto.trim() ? 0.5 : 1,
              })}
            >
              {enviando ? <ActivityIndicator color="#FFFFFF" /> : <Ionicons name="send" size={20} color="#FFFFFF" />}
            </Pressable>
          </View>
        ) : (
          <Text style={{ color: cores.textoSuave, textAlign: 'center', padding: 16, borderTopWidth: 1, borderColor: cores.borda }}>
            Vocês não podem conversar no momento.
          </Text>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
