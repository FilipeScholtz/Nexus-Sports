import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { cores, estilos } from '../lib/tema';

// Campo de texto com botão de enviar, na base das telas de conversa.
export default function BarraMensagem({ valor, aoMudar, aoEnviar, enviando }) {
  const vazio = !valor.trim();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10, borderTopWidth: 1, borderColor: cores.borda, backgroundColor: cores.superficie }}>
      <TextInput
        style={[estilos.campo, { flex: 1, marginBottom: 0, maxHeight: 120, paddingVertical: 10 }]}
        value={valor}
        onChangeText={aoMudar}
        placeholder="Mensagem"
        placeholderTextColor={cores.textoSuave}
        multiline
        maxLength={1000}
      />
      <Pressable
        onPress={aoEnviar}
        disabled={enviando || vazio}
        accessibilityLabel="Enviar"
        style={({ pressed }) => ({
          width: 46,
          height: 46,
          borderRadius: 23,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? cores.primariaEscura : cores.primaria,
          opacity: enviando || vazio ? 0.5 : 1,
        })}
      >
        {enviando ? <ActivityIndicator color="#FFFFFF" /> : <Ionicons name="send" size={20} color="#FFFFFF" />}
      </Pressable>
    </View>
  );
}
