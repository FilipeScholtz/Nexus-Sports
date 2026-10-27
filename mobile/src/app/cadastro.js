import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput } from 'react-native';
import { Link, router } from 'expo-router';
import CampoSenha from '../components/CampoSenha';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { dataParaISO, mascararData } from '../lib/formato';
import { cores, estilos } from '../lib/tema';

export default function Cadastro() {
  const { entrar } = useAuth();
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [nascimento, setNascimento] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const completo = nome.trim() && email.trim() && senha && nascimento.length === 10;

  async function criarConta() {
    setErro('');
    if (senha.length < 8) return setErro('A senha deve ter ao menos 8 caracteres.');
    setEnviando(true);
    try {
      await api('POST', '/auth/cadastro', {
        nome: nome.trim(),
        email: email.trim(),
        senha,
        data_nascimento: dataParaISO(nascimento),
      });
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
        <Text style={estilos.titulo}>Criar conta</Text>
        <Text style={estilos.subtitulo}>Cadastro permitido para maiores de 18 anos.</Text>

        <Text style={estilos.rotulo}>Nome</Text>
        <TextInput
          style={estilos.campo}
          value={nome}
          onChangeText={setNome}
          placeholder="Seu nome"
          placeholderTextColor={cores.textoSuave}
          autoComplete="name"
        />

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
        <CampoSenha value={senha} onChangeText={setSenha} placeholder="Mínimo de 8 caracteres" />

        <Text style={estilos.rotulo}>Data de nascimento</Text>
        <TextInput
          style={estilos.campo}
          value={nascimento}
          onChangeText={(t) => setNascimento(mascararData(t))}
          placeholder="DD/MM/AAAA"
          placeholderTextColor={cores.textoSuave}
          keyboardType="number-pad"
          maxLength={10}
        />

        {!!erro && <Text style={estilos.erro}>{erro}</Text>}

        <Pressable
          onPress={criarConta}
          disabled={enviando || !completo}
          style={({ pressed }) => [
            estilos.botao,
            pressed && estilos.botaoPressionado,
            (enviando || !completo) && estilos.botaoDesativado,
          ]}
        >
          <Text style={estilos.botaoTexto}>{enviando ? 'Criando...' : 'Criar conta'}</Text>
        </Pressable>

        <Link href="/login" style={estilos.link}>Já tenho conta</Link>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
