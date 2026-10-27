import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { IconeEsporte } from '../lib/esportes';
import { marcar } from '../lib/preferencias';
import { cores, estilos } from '../lib/tema';

// Seleção de esportes favoritos (RF03). Aberta após o primeiro login ou pelo Perfil (?editar=1).
export default function Esportes() {
  const { usuario, recarregar } = useAuth();
  const { editar } = useLocalSearchParams();
  const [modalidades, setModalidades] = useState([]);
  const [selecionadas, setSelecionadas] = useState(() => new Set(usuario?.modalidades.map((m) => m.id)));
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    api('GET', '/modalidades').then(setModalidades).catch((e) => setErro(e.message));
  }, []);

  const alternar = (id) =>
    setSelecionadas((atual) => {
      const nova = new Set(atual);
      nova.has(id) ? nova.delete(id) : nova.add(id);
      return nova;
    });

  const concluir = () => (editar ? router.back() : router.replace('/'));

  async function salvar() {
    setErro('');
    setSalvando(true);
    try {
      await api('PUT', '/me/modalidades', { modalidades: [...selecionadas] });
      await recarregar();
      concluir();
    } catch (e) {
      setErro(e.message);
    } finally {
      setSalvando(false);
    }
  }

  async function pular() {
    await marcar('pulouEsportes', usuario.id);
    concluir();
  }

  const total = selecionadas.size;

  return (
    <SafeAreaView style={estilos.telaTopo}>
      <ScrollView contentContainerStyle={{ padding: 24 }}>
        <Text style={estilos.titulo}>Selecione seus esportes favoritos</Text>
        <Text style={estilos.subtitulo}>Usaremos para filtrar locais e pessoas. Você pode mudar depois no Perfil.</Text>

        {modalidades.length === 0 && !erro && <ActivityIndicator color={cores.primaria} />}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {modalidades.map((m) => {
            const ativo = selecionadas.has(m.id);
            return (
              <Pressable
                key={m.id}
                onPress={() => alternar(m.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: ativo }}
                accessibilityLabel={m.nome}
                style={{ width: '33.33%', alignItems: 'center', marginBottom: 24 }}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: cores.texto, marginBottom: 8 }}>{m.nome}</Text>
                <View
                  style={{
                    width: 76,
                    height: 76,
                    borderRadius: 38,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 2,
                    borderColor: ativo ? cores.primaria : cores.borda,
                    backgroundColor: ativo ? cores.primaria : cores.superficie,
                  }}
                >
                  <IconeEsporte nome={m.nome} size={36} color={ativo ? '#FFFFFF' : cores.textoSuave} />
                </View>
              </Pressable>
            );
          })}
        </View>

        {!!erro && <Text style={estilos.erro}>{erro}</Text>}

        <Pressable
          onPress={salvar}
          disabled={salvando || total === 0}
          style={({ pressed }) => [
            estilos.botao,
            pressed && estilos.botaoPressionado,
            (salvando || total === 0) && estilos.botaoDesativado,
          ]}
        >
          <Text style={estilos.botaoTexto}>
            {salvando ? 'Salvando...' : total === 0 ? 'Selecione ao menos um' : `Salvar (${total} selecionado${total > 1 ? 's' : ''})`}
          </Text>
        </Pressable>

        {!editar && (
          <Pressable onPress={pular}>
            <Text style={estilos.link}>Pular por enquanto</Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
