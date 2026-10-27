import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Avatar from '../../components/Avatar';
import CampoSenha from '../../components/CampoSenha';
import Confirmacao from '../../components/Confirmacao';
import PainelInferior from '../../components/PainelInferior';
import { api, salvarToken } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { IconeEsporte } from '../../lib/esportes';
import { escolherFoto } from '../../lib/fotos';
import { cores, estilos } from '../../lib/tema';

const cartao = { backgroundColor: cores.superficie, borderWidth: 1, borderColor: cores.borda, borderRadius: 12, padding: 16, marginBottom: 16 };

// Perfil do próprio usuário: foto, bio, visibilidade, esportes e localização (RF03, RF04, RF14).
export default function Perfil() {
  const { usuario, recarregar, sair } = useAuth();
  const [erro, setErro] = useState('');
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const [editando, setEditando] = useState(false);
  const [confirmacao, setConfirmacao] = useState(null);
  const [trocandoSenha, setTrocandoSenha] = useState(false);
  const [avisoSenha, setAvisoSenha] = useState('');

  async function executar(acao) {
    setErro('');
    try {
      await acao();
      await recarregar();
    } catch (e) {
      setErro(e.message);
    }
  }

  async function trocarFoto() {
    setEnviandoFoto(true);
    await executar(async () => {
      const imagem = await escolherFoto([1, 1]);
      if (imagem) await api('PUT', '/me/foto', { imagem });
    });
    setEnviandoFoto(false);
  }

  const alternarPublico = (valor) => executar(() => api('PUT', '/me/perfil', { perfil_publico: valor }));

  // Revogar apaga a posição aproximada guardada no servidor (RN03).
  const revogar = () =>
    setConfirmacao({
      titulo: 'Desativar localização?',
      mensagem: 'Sua posição guardada será apagada e você deixará de ver e de aparecer para praticantes próximos.',
      textoConfirmar: 'Desativar',
      acao: async () => {
        await api('PUT', '/me/localizacao', { consentimento: false });
        await recarregar();
      },
    });

  return (
    <SafeAreaView style={estilos.telaTopo} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <View style={{ alignItems: 'center', marginBottom: 16 }}>
          <Pressable onPress={trocarFoto} disabled={enviandoFoto} accessibilityLabel="Trocar foto de perfil">
            <Avatar nome={usuario.nome} foto={usuario.foto} tamanho={104} />
            <View style={{ position: 'absolute', right: 0, bottom: 0, width: 34, height: 34, borderRadius: 17, backgroundColor: cores.primaria, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: cores.fundo }}>
              {enviandoFoto ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="camera" size={16} color="#FFFFFF" />}
            </View>
          </Pressable>
          <Text style={[estilos.titulo, { marginTop: 12, marginBottom: 0, textAlign: 'center' }]}>{usuario.nome}</Text>
          <Text style={{ color: cores.textoSuave, fontSize: 15 }}>{usuario.email}</Text>
          <Text style={{ color: usuario.bio ? cores.texto : cores.textoSuave, fontSize: 15, textAlign: 'center', marginTop: 8, fontStyle: usuario.bio ? 'italic' : 'normal' }}>
            {usuario.bio ? `“${usuario.bio}”` : 'Sem bio ainda.'}
          </Text>
          <Pressable onPress={() => setEditando(true)} style={[estilos.botaoSecundario, { alignSelf: 'stretch' }]}>
            <Text style={estilos.botaoSecundarioTexto}>Editar nome e bio</Text>
          </Pressable>
        </View>

        {!!erro && <Text style={estilos.erro}>{erro}</Text>}

        <View style={cartao}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[estilos.rotulo, { marginBottom: 0 }]}>Perfil público</Text>
            <Switch
              value={usuario.perfil_publico}
              onValueChange={alternarPublico}
              trackColor={{ true: cores.primaria, false: cores.borda }}
              thumbColor="#FFFFFF"
              accessibilityLabel="Perfil público"
            />
          </View>
          <Text style={{ color: cores.textoSuave, marginTop: 6 }}>
            {usuario.perfil_publico
              ? 'Outros praticantes veem sua foto, bio e esportes favoritos.'
              : 'Outros praticantes veem apenas seu nome.'}
          </Text>
        </View>

        <View style={cartao}>
          <Text style={estilos.rotulo}>Meus esportes</Text>
          {usuario.modalidades.length === 0 ? (
            <Text style={{ color: cores.textoSuave }}>Nenhum esporte selecionado.</Text>
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {usuario.modalidades.map((m) => (
                <View key={m.id} style={[estilos.chip, { marginRight: 0 }]}>
                  <IconeEsporte nome={m.nome} size={16} color={cores.primaria} />
                  <Text style={estilos.chipTexto}>{m.nome}</Text>
                </View>
              ))}
            </View>
          )}
          <Pressable onPress={() => router.push('/esportes?editar=1')} style={estilos.botaoSecundario}>
            <Text style={estilos.botaoSecundarioTexto}>Editar esportes</Text>
          </Pressable>
        </View>

        <View style={cartao}>
          <Text style={estilos.rotulo}>Localização</Text>
          <Text style={{ color: cores.textoSuave }}>
            {usuario.compartilha_localizacao
              ? 'Ativada: guardamos apenas sua posição aproximada (cerca de 500 m).'
              : 'Desativada: você não aparece para outros praticantes.'}
          </Text>
          {usuario.compartilha_localizacao ? (
            <Pressable onPress={revogar} style={[estilos.botaoSecundario, { borderColor: cores.erro }]}>
              <Text style={[estilos.botaoSecundarioTexto, { color: cores.erro }]}>Desativar localização</Text>
            </Pressable>
          ) : (
            <Pressable onPress={() => router.push('/consentimento?editar=1')} style={estilos.botaoSecundario}>
              <Text style={estilos.botaoSecundarioTexto}>Ativar localização</Text>
            </Pressable>
          )}
        </View>

        <View style={cartao}>
          <Text style={estilos.rotulo}>Segurança</Text>
          <Text style={{ color: cores.textoSuave }}>Ao trocar a senha, os outros aparelhos conectados são desconectados.</Text>
          {!!avisoSenha && <Text style={{ color: cores.primaria, fontWeight: '600', marginTop: 8 }}>{avisoSenha}</Text>}
          <Pressable onPress={() => { setAvisoSenha(''); setTrocandoSenha(true); }} style={estilos.botaoSecundario}>
            <Text style={estilos.botaoSecundarioTexto}>Trocar senha</Text>
          </Pressable>
        </View>

        <Pressable
          onPress={async () => { await sair(); router.replace('/login'); }}
          style={({ pressed }) => [estilos.botao, pressed && estilos.botaoPressionado]}
        >
          <Text style={estilos.botaoTexto}>Sair</Text>
        </Pressable>
      </ScrollView>

      <Confirmacao pedido={confirmacao} aoFechar={() => setConfirmacao(null)} />
      <TrocarSenha
        aberto={trocandoSenha}
        aoFechar={() => setTrocandoSenha(false)}
        aoConcluir={() => setAvisoSenha('Senha alterada com sucesso.')}
      />
      <EditarPerfil
        aberto={editando}
        usuario={usuario}
        aoFechar={() => setEditando(false)}
        aoSalvar={(dados) => executar(() => api('PUT', '/me/perfil', dados))}
      />
    </SafeAreaView>
  );
}

// Troca de senha (RF15). O servidor devolve um token novo para manter este aparelho conectado.
function TrocarSenha({ aberto, aoFechar, aoConcluir }) {
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  const fechar = () => {
    setAtual('');
    setNova('');
    setConfirmacao('');
    setErro('');
    aoFechar();
  };

  async function salvar() {
    setErro('');
    if (nova.length < 8) return setErro('A nova senha deve ter ao menos 8 caracteres.');
    if (nova !== confirmacao) return setErro('As senhas não coincidem.');
    setSalvando(true);
    try {
      const { token } = await api('PUT', '/me/senha', { senha_atual: atual, nova_senha: nova });
      await salvarToken(token);
      fechar();
      aoConcluir();
    } catch (e) {
      setErro(e.message);
    } finally {
      setSalvando(false);
    }
  }

  const completo = atual && nova && confirmacao;

  return (
    <PainelInferior visivel={aberto} aoFechar={fechar}>
      <Text style={[estilos.rotulo, { fontSize: 18, marginBottom: 12 }]}>Trocar senha</Text>
      <Text style={estilos.rotulo}>Senha atual</Text>
      <CampoSenha value={atual} onChangeText={setAtual} placeholder="Sua senha atual" />
      <Text style={estilos.rotulo}>Nova senha</Text>
      <CampoSenha value={nova} onChangeText={setNova} placeholder="Mínimo de 8 caracteres" />
      <Text style={estilos.rotulo}>Confirmar nova senha</Text>
      <CampoSenha value={confirmacao} onChangeText={setConfirmacao} placeholder="Repita a nova senha" />
      {!!erro && <Text style={estilos.erro}>{erro}</Text>}
      <Pressable
        onPress={salvar}
        disabled={salvando || !completo}
        style={({ pressed }) => [estilos.botao, pressed && estilos.botaoPressionado, (salvando || !completo) && estilos.botaoDesativado]}
      >
        <Text style={estilos.botaoTexto}>{salvando ? 'Salvando...' : 'Trocar senha'}</Text>
      </Pressable>
    </PainelInferior>
  );
}

// Edição de nome e bio no painel inferior.
function EditarPerfil({ aberto, usuario, aoFechar, aoSalvar }) {
  const [nome, setNome] = useState(usuario.nome);
  const [bio, setBio] = useState(usuario.bio || '');
  const [salvando, setSalvando] = useState(false);
  const [preenchido, setPreenchido] = useState(false);

  // Preenche os campos com os dados atuais a cada abertura.
  if (aberto && !preenchido) {
    setPreenchido(true);
    setNome(usuario.nome);
    setBio(usuario.bio || '');
  }

  const fechar = () => {
    setPreenchido(false);
    aoFechar();
  };

  async function salvar() {
    setSalvando(true);
    await aoSalvar({ nome: nome.trim(), bio: bio.trim() });
    setSalvando(false);
    fechar();
  }

  return (
    <PainelInferior visivel={aberto} aoFechar={fechar}>
      <Text style={[estilos.rotulo, { fontSize: 18, marginBottom: 12 }]}>Editar perfil</Text>
      <Text style={estilos.rotulo}>Nome</Text>
      <TextInput style={estilos.campo} value={nome} onChangeText={setNome} maxLength={60} />
      <Text style={estilos.rotulo}>Bio</Text>
      <TextInput
        style={[estilos.campo, { minHeight: 80, textAlignVertical: 'top', marginBottom: 4 }]}
        value={bio}
        onChangeText={setBio}
        placeholder="Ex.: Futebol aos sábados, nível intermediário"
        placeholderTextColor={cores.textoSuave}
        multiline
        maxLength={200}
      />
      <Text style={{ color: cores.textoSuave, fontSize: 12, textAlign: 'right', marginBottom: 12 }}>{bio.length}/200</Text>
      <Pressable
        onPress={salvar}
        disabled={salvando || !nome.trim()}
        style={({ pressed }) => [estilos.botao, pressed && estilos.botaoPressionado, (salvando || !nome.trim()) && estilos.botaoDesativado]}
      >
        <Text style={estilos.botaoTexto}>{salvando ? 'Salvando...' : 'Salvar'}</Text>
      </Pressable>
    </PainelInferior>
  );
}
