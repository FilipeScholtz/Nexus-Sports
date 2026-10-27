import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { IconeEsporte } from '../../lib/esportes';
import { CENTRO_PADRAO, obterPosicao } from '../../lib/localizacao';
import { cores, estilos } from '../../lib/tema';

const RAIOS_KM = [2, 5, 10, 20];

const formatarDistancia = (m) => (m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);

// Mapa e lista de espaços esportivos por raio e esporte (RF05, RF11).
export default function Mapa() {
  const { usuario } = useAuth();
  const mapa = useRef(null);
  const favoritos = usuario.modalidades.map((m) => m.id);
  const compartilha = usuario.compartilha_localizacao;

  const [centro, setCentro] = useState(null);
  const [modalidades, setModalidades] = useState([]);
  const [filtro, setFiltro] = useState(favoritos.length ? 'meus' : 'todos');
  const [raioKm, setRaioKm] = useState(5);
  const [locais, setLocais] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');

  // Com consentimento usa a posição do celular; sem ele, o centro padrão.
  useEffect(() => {
    (async () => {
      const pos = compartilha ? await obterPosicao().catch(() => null) : null;
      setCentro(pos || CENTRO_PADRAO);
    })();
    api('GET', '/modalidades').then(setModalidades).catch(() => {});
  }, [compartilha]);

  useEffect(() => {
    if (!centro) return;
    const ids = filtro === 'meus' ? favoritos : filtro === 'todos' ? [] : [filtro];
    const params = `lat=${centro.lat}&lng=${centro.lng}&raio_m=${raioKm * 1000}` +
      (ids.length ? `&modalidades=${ids.join(',')}` : '');
    setCarregando(true);
    setErro('');
    api('GET', `/locais?${params}`)
      .then(setLocais)
      .catch((e) => setErro(e.message))
      .finally(() => setCarregando(false));
  }, [centro, filtro, raioKm, favoritos.join(',')]);

  const focar = (l) =>
    mapa.current?.animateToRegion(
      { latitude: l.latitude, longitude: l.longitude, latitudeDelta: 0.012, longitudeDelta: 0.012 },
      500
    );

  const Chip = ({ ativo, onPress, children }) => (
    <Pressable onPress={onPress} style={[estilos.chip, ativo && estilos.chipAtivo]}>{children}</Pressable>
  );

  return (
    <SafeAreaView style={estilos.telaTopo} edges={['top']}>
      <Text style={estilos.cabecalho}>Espaços esportivos</Text>

      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          {favoritos.length > 0 && (
            <Chip ativo={filtro === 'meus'} onPress={() => setFiltro('meus')}>
              <Text style={[estilos.chipTexto, filtro === 'meus' && estilos.chipTextoAtivo]}>Meus esportes</Text>
            </Chip>
          )}
          <Chip ativo={filtro === 'todos'} onPress={() => setFiltro('todos')}>
            <Text style={[estilos.chipTexto, filtro === 'todos' && estilos.chipTextoAtivo]}>Todos</Text>
          </Chip>
          {modalidades.map((m) => (
            <Chip key={m.id} ativo={filtro === m.id} onPress={() => setFiltro(m.id)}>
              <IconeEsporte nome={m.nome} size={16} color={filtro === m.id ? '#FFFFFF' : cores.textoSuave} />
              <Text style={[estilos.chipTexto, filtro === m.id && estilos.chipTextoAtivo]}>{m.nome}</Text>
            </Chip>
          ))}
        </ScrollView>
      </View>

      {!compartilha && (
        <Text style={{ marginHorizontal: 16, marginBottom: 8, padding: 10, borderRadius: 8, backgroundColor: '#FFF4EC', color: cores.texto, fontSize: 13 }}>
          Mostrando a partir do centro de Porto Alegre. Ative a localização no Perfil para ver os locais mais próximos de você.
        </Text>
      )}

      <View style={{ height: '40%' }}>
        {centro ? (
          <MapView
            key={`${centro.lat},${centro.lng}`}
            ref={mapa}
            style={{ flex: 1 }}
            showsUserLocation={compartilha}
            initialRegion={{ latitude: centro.lat, longitude: centro.lng, latitudeDelta: 0.08, longitudeDelta: 0.08 }}
          >
            {locais.map((l) => (
              <Marker
                key={l.id}
                coordinate={{ latitude: l.latitude, longitude: l.longitude }}
                title={l.nome}
                description={formatarDistancia(l.distancia_m)}
                pinColor="orange"
              />
            ))}
          </MapView>
        ) : (
          <ActivityIndicator style={{ flex: 1 }} color={cores.primaria} />
        )}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10 }}>
        <Text style={[estilos.chipTexto, { marginRight: 8 }]}>Raio:</Text>
        {RAIOS_KM.map((r) => (
          <Chip key={r} ativo={raioKm === r} onPress={() => setRaioKm(r)}>
            <Text style={[estilos.chipTexto, raioKm === r && estilos.chipTextoAtivo]}>{r} km</Text>
          </Chip>
        ))}
      </View>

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
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              {l.modalidades.map((m) => (
                <IconeEsporte key={m.id} nome={m.nome} size={20} color={cores.textoSuave} />
              ))}
            </View>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}
