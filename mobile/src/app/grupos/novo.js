import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Chip from '../../components/Chip';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { dataParaISO, formatarDistancia, mascararData, mascararHora } from '../../lib/formato';
import { CENTRO_PADRAO, obterPosicao } from '../../lib/localizacao';
import { cores, estilos } from '../../lib/tema';

// Data e hora válidas e no futuro? ("08/11/2026", "16:00")
function validarDataHora(data, hora) {
  if (data.length !== 10 || hora.length !== 5) return 'Informe a data (DD/MM/AAAA) e a hora (HH:MM).';
  const [dia, mes, ano] = data.split('/').map(Number);
  const [h, min] = hora.split(':').map(Number);
  const d = new Date(ano, mes - 1, dia, h, min);
  const existe = d.getDate() === dia && d.getMonth() === mes - 1 && h < 24 && min < 60;
  if (!existe) return 'Data ou hora inválida.';
  if (d <= new Date()) return 'Escolha uma data e hora no futuro.';
  return null;
}

// Criação de grupo ou dupla com modalidade, local, data e hora (RF07).
export default function NovoGrupo() {
  const { usuario } = useAuth();
  const [modalidades, setModalidades] = useState([]);
  const [nome, setNome] = useState('');
  const [modalidadeId, setModalidadeId] = useState(usuario.modalidades[0]?.id ?? null);
  const [locais, setLocais] = useState([]);
  const [localId, setLocalId] = useState(null);
  const [carregandoLocais, setCarregandoLocais] = useState(false);
  const [centro, setCentro] = useState(null);
  const [data, setData] = useState('');
  const [hora, setHora] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    api('GET', '/modalidades').then(setModalidades).catch((e) => setErro(e.message));
    (async () => {
      const pos = usuario.compartilha_localizacao ? await obterPosicao().catch(() => null) : null;
      setCentro(pos || CENTRO_PADRAO);
    })();
  }, []);

  // Locais (até 20 km) que comportam o esporte escolhido, do mais próximo ao mais distante.
  useEffect(() => {
    if (!centro || !modalidadeId) return;
    setLocalId(null);
    setCarregandoLocais(true);
    api('GET', `/locais?lat=${centro.lat}&lng=${centro.lng}&raio_m=20000&modalidades=${modalidadeId}`)
      .then(setLocais)
      .catch((e) => setErro(e.message))
      .finally(() => setCarregandoLocais(false));
  }, [centro, modalidadeId]);

  const completo = nome.trim() && modalidadeId && localId && data && hora;

  async function criar() {
    setErro('');
    const problema = validarDataHora(data, hora);
    if (problema) return setErro(problema);
    setSalvando(true);
    try {
      await api('POST', '/grupos', {
        nome: nome.trim(),
        modalidade_id: modalidadeId,
        local_id: localId,
        data_hora: `${dataParaISO(data)}T${hora}`,
      });
      router.back();
    } catch (e) {
      setErro(e.message);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <SafeAreaView style={estilos.telaTopo}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => router.back()} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
            <Ionicons name="chevron-back" size={22} color={cores.primaria} />
            <Text style={{ color: cores.primaria, fontSize: 16, fontWeight: '600' }}>Voltar</Text>
          </Pressable>

          <Text style={estilos.titulo}>Criar grupo</Text>
          <Text style={estilos.subtitulo}>Combine um treino ou partida com outros praticantes.</Text>

          <Text style={estilos.rotulo}>Nome do grupo</Text>
          <TextInput
            style={estilos.campo}
            value={nome}
            onChangeText={setNome}
            placeholder="Ex.: Futebol de sábado"
            placeholderTextColor={cores.textoSuave}
            maxLength={60}
          />

          <Text style={estilos.rotulo}>Esporte</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, marginBottom: 16 }}>
            {modalidades.map((m) => (
              <Chip key={m.id} texto={m.nome} esporte={m.nome} ativo={modalidadeId === m.id} onPress={() => setModalidadeId(m.id)} />
            ))}
          </View>

          <Text style={estilos.rotulo}>Local</Text>
          {!modalidadeId && <Text style={{ color: cores.textoSuave, marginBottom: 16 }}>Escolha um esporte para ver os locais.</Text>}
          {carregandoLocais && <ActivityIndicator style={{ marginBottom: 16 }} color={cores.primaria} />}
          {modalidadeId && !carregandoLocais && locais.length === 0 && (
            <Text style={{ color: cores.textoSuave, marginBottom: 16 }}>Nenhum local para este esporte em até 20 km.</Text>
          )}
          {locais.map((l) => {
            const ativo = localId === l.id;
            return (
              <Pressable
                key={l.id}
                onPress={() => setLocalId(l.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: ativo }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  borderWidth: ativo ? 2 : 1,
                  borderColor: ativo ? cores.primaria : cores.borda,
                  backgroundColor: ativo ? '#FFF4EC' : cores.superficie,
                  borderRadius: 10,
                  padding: 12,
                  marginBottom: 8,
                }}
              >
                <Ionicons name={ativo ? 'radio-button-on' : 'radio-button-off'} size={20} color={ativo ? cores.primaria : cores.textoSuave} />
                <Text style={{ flex: 1, fontSize: 15, color: cores.texto }}>{l.nome}</Text>
                <Text style={{ color: cores.textoSuave }}>{formatarDistancia(l.distancia_m)}</Text>
              </Pressable>
            );
          })}

          <View style={{ flexDirection: 'row', gap: 12, marginTop: 8 }}>
            <View style={{ flex: 3 }}>
              <Text style={estilos.rotulo}>Data</Text>
              <TextInput
                style={estilos.campo}
                value={data}
                onChangeText={(t) => setData(mascararData(t))}
                placeholder="DD/MM/AAAA"
                placeholderTextColor={cores.textoSuave}
                keyboardType="number-pad"
                maxLength={10}
              />
            </View>
            <View style={{ flex: 2 }}>
              <Text style={estilos.rotulo}>Hora</Text>
              <TextInput
                style={estilos.campo}
                value={hora}
                onChangeText={(t) => setHora(mascararHora(t))}
                placeholder="HH:MM"
                placeholderTextColor={cores.textoSuave}
                keyboardType="number-pad"
                maxLength={5}
              />
            </View>
          </View>

          {!!erro && <Text style={estilos.erro}>{erro}</Text>}

          <Pressable
            onPress={criar}
            disabled={salvando || !completo}
            style={({ pressed }) => [
              estilos.botao,
              pressed && estilos.botaoPressionado,
              (salvando || !completo) && estilos.botaoDesativado,
            ]}
          >
            <Text style={estilos.botaoTexto}>{salvando ? 'Criando...' : 'Criar grupo'}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
