import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import FiltroEsportes, { filtroInicial, idsDoFiltro } from '../../components/FiltroEsportes';
import { api, fonteFoto } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { IconeEsporte } from '../../lib/esportes';
import { formatarDataHora } from '../../lib/formato';
import { cores, estilos } from '../../lib/tema';

// Lista de grupos e entrada em grupo (RF07, RF08).
export default function Grupos() {
  const { usuario } = useAuth();
  const favoritos = usuario.modalidades.map((m) => m.id);

  const [filtro, setFiltro] = useState(filtroInicial(favoritos));
  const [grupos, setGrupos] = useState([]);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [entrando, setEntrando] = useState(null);

  const carregar = useCallback(() => {
    const ids = idsDoFiltro(filtro, favoritos);
    setCarregando(true);
    setErro('');
    api('GET', '/grupos' + (ids.length ? `?modalidades=${ids.join(',')}` : ''))
      .then(setGrupos)
      .catch((e) => setErro(e.message))
      .finally(() => setCarregando(false));
  }, [filtro, favoritos.join(',')]);

  // Recarrega ao voltar para a aba (ex.: depois de criar um grupo).
  useFocusEffect(carregar);

  async function entrar(g) {
    setEntrando(g.id);
    try {
      await api('POST', `/grupos/${g.id}/entrar`);
      setGrupos((atual) =>
        atual.map((x) => (x.id === g.id ? { ...x, participando: true, participantes: x.participantes + 1 } : x))
      );
    } catch (e) {
      Alert.alert('Não foi possível entrar', e.message);
    } finally {
      setEntrando(null);
    }
  }

  return (
    <SafeAreaView style={estilos.telaTopo} edges={['top']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 16 }}>
        <Text style={estilos.cabecalho}>Grupos</Text>
        <Pressable
          onPress={() => router.push('/grupos/novo')}
          style={({ pressed }) => [
            { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: cores.primaria, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
            pressed && estilos.botaoPressionado,
          ]}
        >
          <Ionicons name="add" size={18} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Criar grupo</Text>
        </Pressable>
      </View>

      <FiltroEsportes filtro={filtro} onChange={setFiltro} favoritos={favoritos} />

      {!!erro && <Text style={[estilos.erro, { marginHorizontal: 16 }]}>{erro}</Text>}

      <FlatList
        data={grupos}
        keyExtractor={(g) => String(g.id)}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }}
        ListHeaderComponent={carregando && <ActivityIndicator style={{ marginVertical: 8 }} color={cores.primaria} />}
        ListEmptyComponent={
          !carregando && (
            <Text style={{ color: cores.textoSuave, textAlign: 'center', marginTop: 16 }}>
              Nenhum grupo encontrado. Que tal criar o primeiro?
            </Text>
          )
        }
        renderItem={({ item: g }) => (
          <Pressable
            onPress={() => router.push(`/grupos/${g.id}`)}
            accessibilityRole="button"
            accessibilityLabel={`Abrir grupo ${g.nome}`}
            style={({ pressed }) => ({
              backgroundColor: pressed ? '#FFF4EC' : cores.superficie,
              borderWidth: 1,
              borderColor: cores.borda,
              borderRadius: 10,
              padding: 12,
              marginBottom: 8,
              opacity: g.cancelado ? 0.7 : 1,
            })}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {g.foto ? (
                <Image source={fonteFoto(g.foto)} style={{ width: 40, height: 40, borderRadius: 20 }} />
              ) : (
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFF4EC', alignItems: 'center', justifyContent: 'center' }}>
                  <IconeEsporte nome={g.modalidade} size={22} color={cores.primaria} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: cores.texto }}>{g.nome}</Text>
                <Text style={{ fontSize: 13, color: cores.textoSuave }}>{g.modalidade}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={cores.textoSuave} />
            </View>

            <View style={{ marginTop: 8, gap: 4 }}>
              <Text style={{ color: cores.texto }}>
                <Ionicons name="location-outline" size={14} /> {g.local}
              </Text>
              <Text style={{ color: cores.texto }}>
                <Ionicons name="time-outline" size={14} /> {formatarDataHora(g.data_hora)}
              </Text>
              <Text style={{ color: cores.texto }}>
                <Ionicons name="people-outline" size={14} /> {g.participantes} participante{g.participantes === 1 ? '' : 's'}
              </Text>
            </View>

            {g.cancelado ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }}>
                <Ionicons name="close-circle" size={20} color={cores.erro} />
                <Text style={{ color: cores.erro, fontWeight: '700' }}>Cancelado</Text>
              </View>
            ) : g.participando ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }}>
                <Ionicons name="checkmark-circle" size={20} color={cores.primaria} />
                <Text style={{ color: cores.primaria, fontWeight: '700' }}>Você participa</Text>
              </View>
            ) : (
              <Pressable
                onPress={() => entrar(g)}
                disabled={entrando === g.id}
                style={({ pressed }) => [estilos.botao, pressed && estilos.botaoPressionado, entrando === g.id && estilos.botaoDesativado]}
              >
                <Text style={estilos.botaoTexto}>{entrando === g.id ? 'Entrando...' : 'Entrar'}</Text>
              </Pressable>
            )}
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}
