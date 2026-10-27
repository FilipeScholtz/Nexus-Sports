import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput } from 'react-native';
import { Link, router } from 'expo-router';
import CampoSenha from '../components/CampoSenha';
import { useAuth } from '../lib/auth';
import { cores, estilos } from '../lib/tema';

export default function Login() {
  const { entrar } = useAuth();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function fazerLogin() {
    setErro('');
    setEnviando(true);
    try {
      await entrar(email.trim(), senha);
      router.replace('/');
    } catch (e) {
      setErro(e.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView contentContainerStyle={estilos.tela} keyboardShouldPersistTaps="handled">
        <Text style={estilos.titulo}>Nexus Sports</Text>
        <Text style={estilos.subtitulo}>Encontre espaços e parceiros para praticar esporte.</Text>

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

        <Text style={estilos.rotulo}>Senha</Text>
        <CampoSenha value={senha} onChangeText={setSenha} placeholder="Sua senha" />

        {!!erro && <Text style={estilos.erro}>{erro}</Text>}

        <Pressable
          onPress={fazerLogin}
          disabled={enviando || !email || !senha}
          style={({ pressed }) => [
            estilos.botao,
            pressed && estilos.botaoPressionado,
            (enviando || !email || !senha) && estilos.botaoDesativado,
          ]}
        >
          <Text style={estilos.botaoTexto}>{enviando ? 'Entrando...' : 'Entrar'}</Text>
        </Pressable>

        <Link href="/cadastro" style={estilos.link}>Criar conta</Link>
        <Link href="/recuperar-senha" style={[estilos.link, { color: cores.textoSuave, marginTop: 14 }]}>
          Esqueci minha senha
        </Link>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
