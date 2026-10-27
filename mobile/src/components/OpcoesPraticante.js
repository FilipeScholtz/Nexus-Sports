import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { IconeEsporte } from '../lib/esportes';
import { cores, estilos } from '../lib/tema';
import Avatar from './Avatar';

// Painel inferior com as ações sobre um praticante: denunciar (RF10) e bloquear (RF09, RN06).
// O bloqueio é confirmado dentro do próprio painel.
export default function OpcoesPraticante({ pessoa, aoFechar, aoDenunciar, aoBloquear }) {
  const insets = useSafeAreaInsets();
  const deslocamento = useRef(new Animated.Value(400)).current;
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (!pessoa) return;
    deslocamento.setValue(400);
    Animated.timing(deslocamento, { toValue: 0, duration: 220, useNativeDriver: true }).start();
  }, [pessoa]);

  const fechar = () => {
    setConfirmando(false);
    setErro('');
    aoFechar();
  };

  async function bloquear() {
    setErro('');
    setEnviando(true);
    try {
      await aoBloquear(pessoa);
      fechar();
    } catch (e) {
      setErro(e.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal visible={!!pessoa} transparent animationType="fade" onRequestClose={fechar}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.5)' }} onPress={fechar} accessibilityLabel="Fechar" />
      {pessoa && (
        <Animated.View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: cores.superficie,
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            paddingHorizontal: 20,
            paddingTop: 10,
            paddingBottom: insets.bottom + 16,
            transform: [{ translateY: deslocamento }],
          }}
        >
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: cores.borda, marginBottom: 16 }} />

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }}>
            <Avatar nome={pessoa.nome} tamanho={52} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 18, fontWeight: '700', color: cores.texto }}>{pessoa.nome}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
                <Text style={{ color: cores.primaria, fontWeight: '600' }}>{pessoa.distancia}</Text>
                {pessoa.modalidades.map((m) => (
                  <IconeEsporte key={m.id} nome={m.nome} size={16} color={cores.textoSuave} />
                ))}
              </View>
            </View>
          </View>

          {confirmando ? (
            <View style={{ borderTopWidth: 1, borderColor: cores.borda, paddingTop: 16 }}>
              <Text style={[estilos.rotulo, { fontSize: 17 }]}>Bloquear {pessoa.nome}?</Text>
              <Text style={{ color: cores.textoSuave, fontSize: 15, marginBottom: 16 }}>
                Vocês deixarão de se ver nas buscas e essa pessoa não poderá entrar nos seus grupos.
              </Text>
              {!!erro && <Text style={estilos.erro}>{erro}</Text>}
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <Pressable onPress={() => setConfirmando(false)} style={[estilos.botaoSecundario, { flex: 1, marginTop: 0 }]}>
                  <Text style={estilos.botaoSecundarioTexto}>Cancelar</Text>
                </Pressable>
                <Pressable
                  onPress={bloquear}
                  disabled={enviando}
                  style={({ pressed }) => [
                    estilos.botao,
                    { flex: 1, marginTop: 0, backgroundColor: pressed ? '#B91C1C' : cores.erro },
                    enviando && estilos.botaoDesativado,
                  ]}
                >
                  <Text style={estilos.botaoTexto}>{enviando ? 'Bloqueando...' : 'Bloquear'}</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <>
              <Opcao
                icone="flag-outline"
                titulo="Denunciar"
                descricao="Informe o motivo; a denúncia fica registrada para análise."
                onPress={() => { fechar(); aoDenunciar(pessoa); }}
              />
              <Opcao
                icone="ban-outline"
                titulo="Bloquear"
                descricao="Vocês deixam de se ver nas buscas e nos seus grupos."
                cor={cores.erro}
                onPress={() => setConfirmando(true)}
              />
              <Pressable onPress={fechar} style={[estilos.botaoSecundario, { borderColor: cores.borda, marginTop: 16 }]}>
                <Text style={[estilos.botaoSecundarioTexto, { color: cores.texto }]}>Cancelar</Text>
              </Pressable>
            </>
          )}
        </Animated.View>
      )}
    </Modal>
  );
}

function Opcao({ icone, titulo, descricao, cor = cores.texto, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingVertical: 14,
        paddingHorizontal: 4,
        borderTopWidth: 1,
        borderColor: cores.borda,
        backgroundColor: pressed ? cores.fundo : 'transparent',
      })}
    >
      <Ionicons name={icone} size={24} color={cor} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: cor }}>{titulo}</Text>
        <Text style={{ fontSize: 14, color: cores.textoSuave }}>{descricao}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={cores.textoSuave} />
    </Pressable>
  );
}
