import { Text, View } from 'react-native';
import { formatarHora } from '../lib/formato';
import { cores } from '../lib/tema';
import Avatar from './Avatar';

// Balão de mensagem. As minhas ficam à direita, em laranja; no chat do grupo,
// as dos outros mostram foto/iniciais e nome do autor.
export default function BalaoMensagem({ mensagem: m, mostrarAutor = false }) {
  const balao = (
    <View
      style={{
        maxWidth: mostrarAutor && !m.minha ? '100%' : '80%',
        backgroundColor: m.minha ? cores.primaria : cores.superficie,
        borderWidth: m.minha ? 0 : 1,
        borderColor: cores.borda,
        borderRadius: 16,
        borderBottomRightRadius: m.minha ? 4 : 16,
        borderBottomLeftRadius: m.minha ? 16 : 4,
        paddingHorizontal: 12,
        paddingVertical: 8,
      }}
    >
      {mostrarAutor && !m.minha && (
        <Text style={{ fontSize: 13, fontWeight: '700', color: cores.primaria, marginBottom: 2 }}>{m.autor.nome}</Text>
      )}
      <Text style={{ fontSize: 15, color: m.minha ? '#FFFFFF' : cores.texto }}>{m.texto}</Text>
      <Text style={{ fontSize: 11, marginTop: 2, alignSelf: 'flex-end', color: m.minha ? '#FFE8D6' : cores.textoSuave }}>
        {formatarHora(m.criado_em)}
      </Text>
    </View>
  );

  if (!mostrarAutor || m.minha) {
    return <View style={{ alignSelf: m.minha ? 'flex-end' : 'flex-start', maxWidth: '80%', marginVertical: 3 }}>{balao}</View>;
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, alignSelf: 'flex-start', maxWidth: '85%', marginVertical: 3 }}>
      <Avatar nome={m.autor.nome} foto={m.autor.foto} tamanho={28} />
      <View style={{ flexShrink: 1 }}>{balao}</View>
    </View>
  );
}
