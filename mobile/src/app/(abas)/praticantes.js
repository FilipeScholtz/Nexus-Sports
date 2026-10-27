import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Avatar from '../../components/Avatar';
import FiltroEsportes, { filtroInicial, idsDoFiltro } from '../../components/FiltroEsportes';
import OpcoesPraticante from '../../components/OpcoesPraticante';
import SeletorRaio from '../../components/SeletorRaio';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { IconeEsporte } from '../../lib/esportes';
import { cores, estilos } from '../../lib/tema';

// Praticantes próximos com faixa de distância, bloqueio e denúncia (RF06, RF09, RF10, RN04, RN05).
export default function Praticantes() {
  const { usuario } = useAuth();
  const favoritos = usuario.modalidades.map((m) => m.id);
  const compartilha = usuario.compartilha_localizacao;

  const [filtro, setFiltro] = useState(filtroInicial(favoritos));
  const [raioKm, setRaioKm] = useState(5);
  const [pessoas, setPessoas] = useState([]);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [opcoesDe, setOpcoesDe] = useState(null);
  const [denunciando, setDenunciando] = useState(null);

  const carregar = useCallback(() => {
    if (!compartilha) return;
    const ids = idsDoFiltro(filtro, favoritos);
    setCarregando(true);
    setErro('');
    api('GET', `/usuarios/proximos?raio_m=${raioKm * 1000}` + (ids.length ? `&modalidades=${ids.join(',')}` : ''))
      .then(setPessoas)
      .catch((e) => setErro(e.message))
      .finally(() => setCarregando(false));
  }, [compartilha, filtro, raioKm, favoritos.join(',')]);

  // Recarrega sempre que a aba ganha foco (ex.: depois de ativar a localização).
  useFocusEffect(carregar);

  // Erros sobem para o painel, que os exibe na própria confirmação.
  async function bloquear(p) {
    await api('POST', '/bloqueios', { usuario_id: p.id });
    setPessoas((atual) => atual.filter((x) => x.id !== p.id));
  }

  if (!compartilha) {
    return (
      <SafeAreaView style={estilos.telaTopo} edges={['top']}>
        <Text style={estilos.cabecalho}>Praticantes próximos</Text>
        <View style={{ padding: 24, alignItems: 'center' }}>
          <Ionicons name="location-outline" size={48} color={cores.primaria} />
          <Text style={[estilos.rotulo, { marginTop: 12, textAlign: 'center' }]}>Ative sua localização para ver praticantes</Text>
          <Text style={{ color: cores.textoSuave, textAlign: 'center' }}>
            Só vê pessoas próximas quem também compartilha a própria localização. Os outros veem apenas uma faixa de distância.
          </Text>
          <Pressable
            onPress={() => router.push('/consentimento?editar=1')}
            style={({ pressed }) => [estilos.botao, pressed && estilos.botaoPressionado, { alignSelf: 'stretch', marginTop: 20 }]}
          >
            <Text style={estilos.botaoTexto}>Ativar localização</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={estilos.telaTopo} edges={['top']}>
      <Text style={estilos.cabecalho}>Praticantes próximos</Text>
      <FiltroEsportes filtro={filtro} onChange={setFiltro} favoritos={favoritos} />
      <SeletorRaio raioKm={raioKm} onChange={setRaioKm} />

      {!!erro && <Text style={[estilos.erro, { marginHorizontal: 16 }]}>{erro}</Text>}

      <FlatList
        data={pessoas}
        keyExtractor={(p) => String(p.id)}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }}
        ListHeaderComponent={carregando && <ActivityIndicator style={{ marginVertical: 8 }} color={cores.primaria} />}
        ListEmptyComponent={
          !carregando && (
            <Text style={{ color: cores.textoSuave, textAlign: 'center', marginTop: 16 }}>
              Ninguém encontrado. Tente aumentar o raio ou mudar o filtro.
            </Text>
          )
        }
        renderItem={({ item: p }) => (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              backgroundColor: cores.superficie,
              borderWidth: 1,
              borderColor: cores.borda,
              borderRadius: 10,
              padding: 12,
              marginBottom: 8,
            }}
          >
            <Avatar nome={p.nome} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: cores.texto }}>{p.nome}</Text>
              <Text style={{ fontSize: 14, color: cores.primaria, fontWeight: '600' }}>{p.distancia}</Text>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                {p.modalidades.map((m) => (
                  <IconeEsporte key={m.id} nome={m.nome} size={18} color={cores.textoSuave} />
                ))}
              </View>
            </View>
            <Pressable onPress={() => setOpcoesDe(p)} hitSlop={10} accessibilityLabel={`Opções para ${p.nome}`}>
              <Ionicons name="ellipsis-vertical" size={22} color={cores.textoSuave} />
            </Pressable>
          </View>
        )}
      />

      <OpcoesPraticante
        pessoa={opcoesDe}
        aoFechar={() => setOpcoesDe(null)}
        aoDenunciar={setDenunciando}
        aoBloquear={bloquear}
      />
      <ModalDenuncia pessoa={denunciando} aoFechar={() => setDenunciando(null)} />
    </SafeAreaView>
  );
}

// Denúncia com motivo obrigatório (RF10).
function ModalDenuncia({ pessoa, aoFechar }) {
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
