import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import CampoSenha from '../components/CampoSenha';
import { api } from '../lib/api';
import { cores, estilos } from '../lib/tema';

// Recuperação de senha por código de 6 dígitos (RF15), em três etapas: e-mail, código e concluído.
export default function RecuperarSenha() {
  const [etapa, setEtapa] = useState('email');
  const [email, setEmail] = useState('');
  const [codigo, setCodigo] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [aviso, setAviso] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function executar(acao) {
    setErro('');
    setEnviando(true);
    try {
      await acao();
    } catch (e) {
      setErro(e.message);
    } finally {
      setEnviando(false);
    }
  }

  const pedirCodigo = () =>
    executar(async () => {
      const r = await api('POST', '/auth/esqueci-senha', { email: email.trim() });
      setAviso(r.mensagem);
      setEtapa('codigo');
    });

  const redefinir = () => {
    if (senha.length < 8) return setErro('A nova senha deve ter ao menos 8 caracteres.');
    if (senha !== confirmacao) return setErro('As senhas não coincidem.');
    return executar(async () => {
      await api('POST', '/auth/redefinir-senha', { email: email.trim(), codigo, nova_senha: senha });
      setEtapa('concluido');
    });
  };

  const botao = (texto, onPress, desativado) => (
    <Pressable
      onPress={onPress}
      disabled={enviando || desativado}
      style={({ pressed }) => [estilos.botao, pressed && estilos.botaoPressionado, (enviando || desativado) && estilos.botaoDesativado]}
    >
      <Text style={estilos.botaoTexto}>{enviando ? 'Aguarde...' : texto}</Text>
    </Pressable>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView contentContainerStyle={estilos.tela} keyboardShouldPersistTaps="handled">
        {etapa === 'concluido' ? (
          <View style={{ alignItems: 'center' }}>
            <Ionicons name="checkmark-circle" size={64} color={cores.primaria} />
            <Text style={[estilos.titulo, { textAlign: 'center', marginTop: 12 }]}>Senha redefinida</Text>
            <Text style={[estilos.subtitulo, { textAlign: 'center' }]}>
              Por segurança, você foi desconectado de todos os aparelhos. Entre com a nova senha.
            </Text>
            <View style={{ alignSelf: 'stretch' }}>{botao('Voltar ao login', () => router.replace('/login'))}</View>
          </View>
        ) : (
          <>
            <Text style={estilos.titulo}>Esqueci minha senha</Text>

            {etapa === 'email' ? (
              <>
                <Text style={estilos.subtitulo}>Informe o e-mail da sua conta. Vamos enviar um código de 6 dígitos.</Text>
                <Text style={estilos.rotulo}>E-mail</Text>
                <TextInput
                  style={estilos.campo}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="voce@email.com"
                  placeholderTextColor={cores.textoSuave}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                />
                {!!erro && <Text style={estilos.erro}>{erro}</Text>}
                {botao('Enviar código', pedirCodigo, !email.trim())}
              </>
            ) : (
              <>
                <Text style={estilos.subtitulo}>{aviso} O código vale por 15 minutos.</Text>
                <Text style={estilos.rotulo}>Código</Text>
                <TextInput
                  style={[estilos.campo, { fontSize: 22, letterSpacing: 8, textAlign: 'center' }]}
                  value={codigo}
                  onChangeText={(t) => setCodigo(t.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  placeholderTextColor={cores.textoSuave}
                  keyboardType="number-pad"
                  maxLength={6}
                />
                <Text style={estilos.rotulo}>Nova senha</Text>
                <CampoSenha value={senha} onChangeText={setSenha} placeholder="Mínimo de 8 caracteres" />
                <Text style={estilos.rotulo}>Confirmar nova senha</Text>
                <CampoSenha value={confirmacao} onChangeText={setConfirmacao} placeholder="Repita a nova senha" />
                {!!erro && <Text style={estilos.erro}>{erro}</Text>}
                {botao('Redefinir senha', redefinir, codigo.length !== 6 || !senha || !confirmacao)}
                <Pressable onPress={pedirCodigo} disabled={enviando}>
                  <Text style={estilos.link}>Reenviar código</Text>
                </Pressable>
              </>
            )}

            <Pressable onPress={() => router.replace('/login')}>
              <Text style={[estilos.link, { color: cores.textoSuave }]}>Voltar ao login</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
