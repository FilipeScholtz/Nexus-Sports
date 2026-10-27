import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { cores, estilos } from '../lib/tema';
import PainelInferior from './PainelInferior';

// Confirmação de ação no painel inferior. `pedido` = { titulo, mensagem, textoConfirmar, acao }
// ou null (fechado). A ação é assíncrona; se falhar, o erro aparece no próprio painel.
export default function Confirmacao({ pedido, aoFechar }) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  const fechar = () => {
    setErro('');
    aoFechar();
  };

  async function confirmar() {
    setErro('');
    setEnviando(true);
    try {
      await pedido.acao();
      fechar();
    } catch (e) {
      setErro(e.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <PainelInferior visivel={!!pedido} aoFechar={fechar}>
      {pedido && (
        <>
          <Text style={[estilos.rotulo, { fontSize: 18 }]}>{pedido.titulo}</Text>
          <Text style={{ color: cores.textoSuave, fontSize: 15, marginBottom: 16 }}>{pedido.mensagem}</Text>
          {!!erro && <Text style={estilos.erro}>{erro}</Text>}
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Pressable onPress={fechar} style={[estilos.botaoSecundario, { flex: 1, marginTop: 0, borderColor: cores.borda }]}>
              <Text style={[estilos.botaoSecundarioTexto, { color: cores.texto }]}>Voltar</Text>
            </Pressable>
            <Pressable
              onPress={confirmar}
              disabled={enviando}
              style={({ pressed }) => [
                estilos.botao,
                { flex: 1, marginTop: 0, backgroundColor: pressed ? '#B91C1C' : cores.erro },
                enviando && estilos.botaoDesativado,
              ]}
            >
              <Text style={estilos.botaoTexto}>{enviando ? 'Aguarde...' : pedido.textoConfirmar}</Text>
            </Pressable>
          </View>
        </>
      )}
    </PainelInferior>
  );
}
