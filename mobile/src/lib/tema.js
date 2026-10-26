import { StyleSheet } from 'react-native';

export const cores = {
  primaria: '#EA7A2C',
  primariaEscura: '#CF6519',
  fundo: '#F8FAFC',
  superficie: '#FFFFFF',
  texto: '#0F172A',
  textoSuave: '#64748B',
  borda: '#CBD5E1',
  erro: '#DC2626',
};

// Estilos compartilhados pelas telas de formulário.
export const estilos = StyleSheet.create({
  tela: { flexGrow: 1, justifyContent: 'center', padding: 24, backgroundColor: cores.fundo },
  titulo: { fontSize: 28, fontWeight: '700', color: cores.texto, marginBottom: 4 },
  subtitulo: { fontSize: 15, color: cores.textoSuave, marginBottom: 24 },
  rotulo: { fontSize: 14, fontWeight: '600', color: cores.texto, marginBottom: 6 },
  campo: {
    backgroundColor: cores.superficie,
    borderWidth: 1,
    borderColor: cores.borda,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: cores.texto,
    marginBottom: 16,
  },
  botao: {
    backgroundColor: cores.primaria,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  botaoPressionado: { backgroundColor: cores.primariaEscura },
  botaoDesativado: { opacity: 0.6 },
  botaoTexto: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  link: { color: cores.primaria, fontSize: 15, fontWeight: '600', textAlign: 'center', marginTop: 20 },
  erro: { color: cores.erro, fontSize: 14, marginBottom: 12 },
});
