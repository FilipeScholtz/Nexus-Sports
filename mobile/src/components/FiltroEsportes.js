import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { api } from '../lib/api';
import Chip from './Chip';

// Valor do filtro: 'meus' (favoritos do perfil), 'todos' ou o id de uma modalidade.
export const filtroInicial = (favoritos) => (favoritos.length ? 'meus' : 'todos');

// Converte o filtro na lista de ids enviada à API ([] = sem filtro).
export const idsDoFiltro = (filtro, favoritos) =>
  filtro === 'meus' ? favoritos : filtro === 'todos' ? [] : [filtro];

export default function FiltroEsportes({ filtro, onChange, favoritos }) {
  const [modalidades, setModalidades] = useState([]);

  useEffect(() => {
    api('GET', '/modalidades').then(setModalidades).catch(() => {});
  }, []);

  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8 }}
      >
        {favoritos.length > 0 && <Chip texto="Meus esportes" ativo={filtro === 'meus'} onPress={() => onChange('meus')} />}
        <Chip texto="Todos" ativo={filtro === 'todos'} onPress={() => onChange('todos')} />
        {modalidades.map((m) => (
          <Chip key={m.id} texto={m.nome} esporte={m.nome} ativo={filtro === m.id} onPress={() => onChange(m.id)} />
        ))}
      </ScrollView>
    </View>
  );
}
