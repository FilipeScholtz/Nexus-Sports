import { useState } from 'react';
import { Alert, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { api } from '../lib/api';
import { cores, estilos } from '../lib/tema';

// Denúncia com motivo obrigatório (RF10). `pessoa` = { id, nome } ou null (fechado).
export default function ModalDenuncia({ pessoa, aoFechar }) {
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const fechar = () => {
    setMotivo('');
    setErro('');
    aoFechar();
  };

  async function enviar() {
    setErro('');
    setEnviando(true);
    try {
      await api('POST', '/denuncias', { usuario_id: pessoa.id, motivo: motivo.trim() });
      fechar();
      Alert.alert('Denúncia registrada', 'Obrigado. Se quiser, você também pode bloquear essa pessoa.');
    } catch (e) {
      setErro(e.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal visible={!!pessoa} transparent animationType="fade" onRequestClose={fechar}>
      <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'center', padding: 24 }}>
        <View style={{ backgroundColor: cores.superficie, borderRadius: 12, padding: 20 }}>
          <Text style={[estilos.rotulo, { fontSize: 18 }]}>Denunciar {pessoa?.nome}</Text>
          <Text style={{ color: cores.textoSuave, marginBottom: 12 }}>Descreva o motivo da denúncia.</Text>
          <TextInput
            style={[estilos.campo, { minHeight: 90, textAlignVertical: 'top' }]}
            value={motivo}
            onChangeText={setMotivo}
            placeholder="Ex.: comportamento inadequado"
            placeholderTextColor={cores.textoSuave}
            multiline
          />
          {!!erro && <Text style={estilos.erro}>{erro}</Text>}
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Pressable onPress={fechar} style={[estilos.botaoSecundario, { flex: 1, marginTop: 0 }]}>
              <Text style={estilos.botaoSecundarioTexto}>Cancelar</Text>
            </Pressable>
            <Pressable
              onPress={enviar}
              disabled={enviando || !motivo.trim()}
              style={({ pressed }) => [
                estilos.botao,
                { flex: 1, marginTop: 0 },
                pressed && estilos.botaoPressionado,
                (enviando || !motivo.trim()) && estilos.botaoDesativado,
              ]}
            >
              <Text style={estilos.botaoTexto}>{enviando ? 'Enviando...' : 'Enviar'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
