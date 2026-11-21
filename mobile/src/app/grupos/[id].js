import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Avatar from '../../components/Avatar';
import ComoChegar from '../../components/ComoChegar';
import Confirmacao from '../../components/Confirmacao';
import PainelInferior from '../../components/PainelInferior';
import { api, fonteFoto } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { IconeEsporte } from '../../lib/esportes';
import { formatarDataHora } from '../../lib/formato';
import { escolherFoto } from '../../lib/fotos';
import { cores, estilos } from '../../lib/tema';

const secao = { backgroundColor: cores.superficie, borderWidth: 1, borderColor: cores.borda, borderRadius: 12, padding: 16, marginBottom: 16 };

// Detalhes do grupo: participantes, entrar/sair e gestão pelo organizador (RF12).
export default function DetalheGrupo() {
  const { id } = useLocalSearchParams();
  const { usuario } = useAuth();
  const [grupo, setGrupo] = useState(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [confirmacao, setConfirmacao] = useState(null);
  const [editando, setEditando] = useState(false);
  const [rotaAberta, setRotaAberta] = useState(false);

  const carregar = useCallback(() => {
    api('GET', `/grupos/${id}`).then(setGrupo).catch((e) => setErro(e.message));
  }, [id]);

  useFocusEffect(carregar);

  // Executa uma ação e recarrega o grupo; erros aparecem no topo da tela.
  async function executar(acao) {
    setErro('');
    setOcupado(true);
    try {
      await acao();
      carregar();
    } catch (e) {
      setErro(e.message);
    } finally {
      setOcupado(false);
    }
  }

  const trocarFoto = () =>
    executar(async () => {
      const imagem = await escolherFoto([16, 9]);
      if (imagem) await api('PUT', `/grupos/${id}/foto`, { imagem });
    });

  if (!grupo) {
    return (
      <SafeAreaView style={[estilos.telaTopo, { padding: 16 }]}>
        <Voltar />
        {erro ? <Text style={estilos.erro}>{erro}</Text> : <ActivityIndicator color={cores.primaria} />}
      </SafeAreaView>
    );
  }

  const ativo = !grupo.cancelado;
  const organizador = grupo.eh_organizador;

  return (
    <SafeAreaView style={estilos.telaTopo}>
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Voltar />

        <View style={{ height: 180, borderRadius: 12, overflow: 'hidden', marginBottom: 16, backgroundColor: '#FFF4EC', alignItems: 'center', justifyContent: 'center' }}>
          {grupo.foto ? (
            <Image source={fonteFoto(grupo.foto)} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          ) : (
            <IconeEsporte nome={grupo.modalidade.nome} size={72} color={cores.primaria} />
          )}
          {organizador && ativo && (
            <Pressable
              onPress={trocarFoto}
              disabled={ocupado}
              style={{ position: 'absolute', right: 10, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(15,23,42,0.7)', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7 }}
            >
              <Ionicons name="camera-outline" size={16} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>{grupo.foto ? 'Trocar foto' : 'Adicionar foto'}</Text>
            </Pressable>
          )}
        </View>

        {!ativo && (
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: '#FEE2E2', borderRadius: 10, padding: 12, marginBottom: 16 }}>
            <Ionicons name="close-circle" size={20} color={cores.erro} />
            <Text style={{ color: cores.erro, fontWeight: '700' }}>Este grupo foi cancelado pelo organizador.</Text>
          </View>
        )}

        <Text style={estilos.titulo}>{grupo.nome}</Text>
        <View style={{ gap: 6, marginBottom: 16 }}>
          <Linha icone={<IconeEsporte nome={grupo.modalidade.nome} size={16} color={cores.textoSuave} />} texto={grupo.modalidade.nome} />
          <Linha icone={<Ionicons name="location-outline" size={16} color={cores.textoSuave} />} texto={grupo.local.nome} />
          <Pressable
            onPress={() => setRotaAberta(true)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Como chegar a ${grupo.local.nome}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 24 }}
          >
            <Ionicons name="navigate-outline" size={16} color={cores.primaria} />
            <Text style={{ color: cores.primaria, fontWeight: '700' }}>Como chegar</Text>
          </Pressable>
          <Linha icone={<Ionicons name="time-outline" size={16} color={cores.textoSuave} />} texto={formatarDataHora(grupo.data_hora)} />
        </View>

        {!!erro && <Text style={estilos.erro}>{erro}</Text>}

        {grupo.participando && (
          <Pressable
            onPress={() => router.push(`/grupos/chat/${grupo.id}`)}
            style={({ pressed }) => [
              estilos.botao,
              pressed && estilos.botaoPressionado,
              { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 0, marginBottom: 16 },
            ]}
          >
            <Ionicons name="chatbubbles-outline" size={20} color="#FFFFFF" />
            <Text style={estilos.botaoTexto}>Chat do grupo</Text>
            {grupo.chat_nao_lidas > 0 && (
              <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: cores.primaria, fontSize: 12, fontWeight: '700' }}>{grupo.chat_nao_lidas}</Text>
              </View>
            )}
          </Pressable>
        )}

        <View style={secao}>
          <Text style={estilos.rotulo}>Descrição</Text>
          <Text style={{ color: grupo.descricao ? cores.texto : cores.textoSuave, fontSize: 15 }}>
            {grupo.descricao || (organizador ? 'Adicione uma descrição: nível, o que levar, ponto de encontro...' : 'Sem descrição.')}
          </Text>
        </View>

        <View style={secao}>
          <Text style={estilos.rotulo}>Participantes ({grupo.total_participantes})</Text>
          {grupo.participantes ? (
            grupo.participantes.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => p.id !== usuario.id && router.push(`/usuarios/${p.id}`)}
                disabled={p.id === usuario.id}
                accessibilityLabel={p.id === usuario.id ? undefined : `Ver perfil de ${p.nome}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}
              >
                <Avatar nome={p.nome} foto={p.foto} tamanho={40} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: '600', color: cores.texto }}>
                    {p.nome}{p.id === usuario.id ? ' (você)' : ''}
                  </Text>
                  {p.organizador && <Text style={{ fontSize: 13, color: cores.primaria, fontWeight: '600' }}>Organizador</Text>}
                </View>
                {organizador && ativo && !p.organizador && (
                  <Pressable
                    hitSlop={8}
                    onPress={() =>
                      setConfirmacao({
                        titulo: `Remover ${p.nome}?`,
                        mensagem: 'Essa pessoa sai do grupo e não poderá entrar novamente.',
                        textoConfirmar: 'Remover',
                        acao: async () => { await api('DELETE', `/grupos/${id}/participantes/${p.id}`); carregar(); },
                      })
                    }
                  >
                    <Text style={{ color: cores.erro, fontWeight: '600' }}>Remover</Text>
                  </Pressable>
                )}
              </Pressable>
            ))
          ) : (
            <Text style={{ color: cores.textoSuave, fontSize: 15 }}>
              Organizado por {grupo.criador.nome}. Entre no grupo para ver quem participa.
            </Text>
          )}
        </View>

        {ativo && !grupo.participando && (
          <Pressable
            onPress={() => executar(() => api('POST', `/grupos/${id}/entrar`))}
            disabled={ocupado}
            style={({ pressed }) => [estilos.botao, pressed && estilos.botaoPressionado, ocupado && estilos.botaoDesativado]}
          >
            <Text style={estilos.botaoTexto}>{ocupado ? 'Entrando...' : 'Entrar no grupo'}</Text>
          </Pressable>
        )}

        {ativo && grupo.participando && !organizador && (
          <Pressable
            onPress={() =>
              setConfirmacao({
                titulo: 'Sair do grupo?',
                mensagem: 'Você poderá entrar de novo depois, se quiser.',
                textoConfirmar: 'Sair',
                acao: async () => { await api('DELETE', `/grupos/${id}/participantes/${usuario.id}`); carregar(); },
              })
            }
            style={[estilos.botaoSecundario, { borderColor: cores.erro }]}
          >
            <Text style={[estilos.botaoSecundarioTexto, { color: cores.erro }]}>Sair do grupo</Text>
          </Pressable>
        )}

        {ativo && organizador && (
          <>
            <Pressable
              onPress={() => setEditando(true)}
              style={({ pressed }) => [estilos.botao, pressed && estilos.botaoPressionado]}
            >
              <Text style={estilos.botaoTexto}>Editar nome e descrição</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                setConfirmacao({
                  titulo: 'Cancelar o grupo?',
                  mensagem: 'Os participantes verão o grupo como cancelado e ninguém mais poderá entrar. Não dá para desfazer.',
                  textoConfirmar: 'Cancelar grupo',
                  acao: async () => { await api('POST', `/grupos/${id}/cancelar`); carregar(); },
                })
              }
              style={[estilos.botaoSecundario, { borderColor: cores.erro }]}
            >
              <Text style={[estilos.botaoSecundarioTexto, { color: cores.erro }]}>Cancelar grupo</Text>
            </Pressable>
          </>
        )}
      </ScrollView>

      <Confirmacao pedido={confirmacao} aoFechar={() => setConfirmacao(null)} />
      <ComoChegar local={rotaAberta ? grupo.local : null} aoFechar={() => setRotaAberta(false)} />
      <EditarGrupo
        grupo={editando ? grupo : null}
        aoFechar={() => setEditando(false)}
        aoSalvar={async (dados) => { await api('PUT', `/grupos/${id}`, dados); carregar(); }}
      />
    </SafeAreaView>
  );
}

function Voltar() {
  return (
    <Pressable onPress={() => router.back()} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
      <Ionicons name="chevron-back" size={22} color={cores.primaria} />
      <Text style={{ color: cores.primaria, fontSize: 16, fontWeight: '600' }}>Voltar</Text>
    </Pressable>
  );
}

function Linha({ icone, texto }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {icone}
      <Text style={{ fontSize: 15, color: cores.texto }}>{texto}</Text>
    </View>
  );
}

// Edição de nome e descrição, no painel inferior.
function EditarGrupo({ grupo, aoFechar, aoSalvar }) {
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [abertoPara, setAbertoPara] = useState(null);

  // Preenche os campos ao abrir.
  if (grupo && abertoPara !== grupo.id) {
    setAbertoPara(grupo.id);
    setNome(grupo.nome);
    setDescricao(grupo.descricao || '');
  }

  const fechar = () => {
    setErro('');
    setAbertoPara(null);
    aoFechar();
  };

  async function salvar() {
    setErro('');
    setSalvando(true);
    try {
      await aoSalvar({ nome: nome.trim(), descricao: descricao.trim() });
      fechar();
    } catch (e) {
      setErro(e.message);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <PainelInferior visivel={!!grupo} aoFechar={fechar}>
      <Text style={[estilos.rotulo, { fontSize: 18, marginBottom: 12 }]}>Editar grupo</Text>
      <Text style={estilos.rotulo}>Nome</Text>
      <TextInput style={estilos.campo} value={nome} onChangeText={setNome} maxLength={60} />
      <Text style={estilos.rotulo}>Descrição</Text>
      <TextInput
        style={[estilos.campo, { minHeight: 100, textAlignVertical: 'top' }]}
        value={descricao}
        onChangeText={setDescricao}
        placeholder="Nível, o que levar, ponto de encontro..."
        placeholderTextColor={cores.textoSuave}
        multiline
        maxLength={500}
      />
      {!!erro && <Text style={estilos.erro}>{erro}</Text>}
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
