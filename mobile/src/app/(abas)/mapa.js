import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import ComoChegar from '../../components/ComoChegar';
import FiltroEsportes, { filtroInicial, idsDoFiltro } from '../../components/FiltroEsportes';
import MapaGoogle from '../../components/MapaGoogle';
import SeletorRaio from '../../components/SeletorRaio';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { IconeEsporte } from '../../lib/esportes';
import { formatarDistancia } from '../../lib/formato';
import { CENTRO_PADRAO, obterPosicao } from '../../lib/localizacao';
import { cores, estilos } from '../../lib/tema';

// Mapa e lista de espaços esportivos por raio e esporte (RF05, RF11).
export default function Mapa() {
  const { usuario } = useAuth();
  const mapa = useRef(null);
  const favoritos = usuario.modalidades.map((m) => m.id);
  const compartilha = usuario.compartilha_localizacao;

  const [centro, setCentro] = useState(null);
  const [minhaPosicao, setMinhaPosicao] = useState(null);
  const [filtro, setFiltro] = useState(filtroInicial(favoritos));
  const [raioKm, setRaioKm] = useState(5);
  const [locais, setLocais] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [rotaPara, setRotaPara] = useState(null);

  // Com consentimento usa a posição do celular (só exibida no mapa, nunca enviada); sem ele, o centro padrão.
  useEffect(() => {
    (async () => {
      const pos = compartilha ? await obterPosicao().catch(() => null) : null;
      setMinhaPosicao(pos);
      setCentro(pos || CENTRO_PADRAO);
    })();
  }, [compartilha]);

  useEffect(() => {
    if (!centro) return;
    const ids = idsDoFiltro(filtro, favoritos);
    const params = `lat=${centro.lat}&lng=${centro.lng}&raio_m=${raioKm * 1000}` +
      (ids.length ? `&modalidades=${ids.join(',')}` : '');
    setCarregando(true);
    setErro('');
    api('GET', `/locais?${params}`)
      .then(setLocais)
      .catch((e) => setErro(e.message))
      .finally(() => setCarregando(false));
  }, [centro, filtro, raioKm, favoritos.join(',')]);

  const focar = (l) => mapa.current?.focar(l);

  // Toque no marcador: centraliza e oferece a rota.
  const aoTocarMarcador = (id) => {
    const l = locais.find((x) => x.id === id);
    if (!l) return;
    focar(l);
    setRotaPara(l);
  };

  return (
    <SafeAreaView style={estilos.telaTopo} edges={['top']}>
      <Text style={estilos.cabecalho}>Espaços esportivos</Text>
      <FiltroEsportes filtro={filtro} onChange={setFiltro} favoritos={favoritos} />

      {!compartilha && (
        <Text style={{ marginHorizontal: 16, marginBottom: 8, padding: 10, borderRadius: 8, backgroundColor: '#FFF4EC', color: cores.texto, fontSize: 13 }}>
          Mostrando a partir do centro de Porto Alegre. Ative a localização no Perfil para ver os locais mais próximos de você.
        </Text>
      )}

      <View style={{ height: '40%' }}>
        {centro ? (
          <MapaGoogle
            key={`${centro.lat},${centro.lng}`}
            ref={mapa}
            centro={centro}
            minhaPosicao={minhaPosicao}
            locais={locais}
            aoTocarLocal={aoTocarMarcador}
          />
        ) : (
          <ActivityIndicator style={{ flex: 1 }} color={cores.primaria} />
        )}
      </View>

      <SeletorRaio raioKm={raioKm} onChange={setRaioKm} />

      {!!erro && <Text style={[estilos.erro, { marginHorizontal: 16 }]}>{erro}</Text>}

      <FlatList
        data={locais}
        keyExtractor={(l) => String(l.id)}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }}
        ListHeaderComponent={carregando && <ActivityIndicator style={{ marginVertical: 8 }} color={cores.primaria} />}
        ListEmptyComponent={
          !carregando && (
            <Text style={{ color: cores.textoSuave, textAlign: 'center', marginTop: 16 }}>
              Nenhum local encontrado. Tente aumentar o raio ou mudar o filtro.
            </Text>
          )
        }
        renderItem={({ item: l, index }) => (
          <Pressable
            onPress={() => focar(l)}
            style={({ pressed }) => ({
              backgroundColor: pressed ? '#FFF4EC' : cores.superficie,
              borderWidth: 1,
              borderColor: index === 0 ? cores.primaria : cores.borda,
              borderRadius: 10,
              padding: 12,
              marginBottom: 8,
            })}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ flex: 1, fontSize: 16, fontWeight: '700', color: cores.texto }}>{l.nome}</Text>
              <Text style={{ fontSize: 15, fontWeight: '700', color: cores.primaria }}>{formatarDistancia(l.distancia_m)}</Text>
            </View>
            {index === 0 && <Text style={{ fontSize: 12, color: cores.primaria, fontWeight: '600' }}>Mais próximo</Text>}
            {!!l.descricao && <Text style={{ fontSize: 14, color: cores.textoSuave, marginTop: 2 }}>{l.descricao}</Text>}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
              {l.modalidades.map((m) => (
                <IconeEsporte key={m.id} nome={m.nome} size={20} color={cores.textoSuave} />
              ))}
              <Pressable
                onPress={() => setRotaPara(l)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Como chegar a ${l.nome}`}
                style={{ marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
                <Ionicons name="navigate-outline" size={18} color={cores.primaria} />
                <Text style={{ color: cores.primaria, fontWeight: '700' }}>Como chegar</Text>
              </Pressable>
            </View>
          </Pressable>
        )}
      />

      <ComoChegar local={rotaPara} aoFechar={() => setRotaPara(null)} />
    </SafeAreaView>
  );
}
