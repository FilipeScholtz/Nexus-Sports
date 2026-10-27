import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Avatar from '../../components/Avatar';
import FiltroEsportes, { filtroInicial, idsDoFiltro } from '../../components/FiltroEsportes';
import ModalDenuncia from '../../components/ModalDenuncia';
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

  // Recarrega sempre que a aba ganha foco (ex.: depois de ativar a localização ou bloquear no perfil).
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
          <Pressable
            onPress={() => router.push(`/usuarios/${p.id}`)}
            accessibilityRole="button"
            accessibilityLabel={`Ver perfil de ${p.nome}`}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              backgroundColor: pressed ? '#FFF4EC' : cores.superficie,
              borderWidth: 1,
              borderColor: cores.borda,
              borderRadius: 10,
              padding: 12,
              marginBottom: 8,
            })}
          >
            <Avatar nome={p.nome} foto={p.foto} />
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
          </Pressable>
        )}
      />

      <OpcoesPraticante
        pessoa={opcoesDe}
        aoFechar={() => setOpcoesDe(null)}
        aoDenunciar={setDenunciando}
        aoBloquear={bloquear}
        aoMensagem={(p) => router.push(`/conversa/${p.id}`)}
      />
      <ModalDenuncia pessoa={denunciando} aoFechar={() => setDenunciando(null)} />
    </SafeAreaView>
  );
}
