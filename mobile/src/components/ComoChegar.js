import { Linking, Platform, Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { IconeEsporte } from '../lib/esportes';
import { formatarDistancia } from '../lib/formato';
import { cores, estilos } from '../lib/tema';
import PainelInferior from './PainelInferior';

// Links de rota até o local (coordenada pública do local, RN09). Nenhum precisa de chave de API;
// a posição do usuário não é enviada: o aplicativo de navegação usa o GPS do próprio celular.
const destinos = (lat, lng) => [
  { nome: 'Waze', icone: 'car-outline', url: `https://waze.com/ul?ll=${lat},${lng}&navigate=yes` },
  { nome: 'Google Maps', icone: 'map-outline', url: `https://www.google.com/maps/dir/?api=1&destination=${lat}%2C${lng}` },
  ...(Platform.OS === 'ios'
    ? [{ nome: 'Apple Maps', icone: 'navigate-outline', url: `https://maps.apple.com/?daddr=${lat},${lng}` }]
    : []),
];

// Painel "Como chegar". `local` = { nome, latitude, longitude, distancia_m?, modalidades? } ou null.
export default function ComoChegar({ local, aoFechar }) {
  return (
    <PainelInferior visivel={!!local} aoFechar={aoFechar}>
      {local && (
        <>
          <Text style={{ fontSize: 18, fontWeight: '700', color: cores.texto }}>{local.nome}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, marginBottom: 12 }}>
            {local.distancia_m != null && (
              <Text style={{ color: cores.primaria, fontWeight: '600' }}>{formatarDistancia(local.distancia_m)}</Text>
            )}
            {(local.modalidades || []).map((m) => (
              <IconeEsporte key={m.id} nome={m.nome} size={16} color={cores.textoSuave} />
            ))}
          </View>
          {destinos(local.latitude, local.longitude).map((d) => (
            <Pressable
              key={d.nome}
              onPress={() => { aoFechar(); Linking.openURL(d.url); }}
              accessibilityRole="button"
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 14,
                paddingVertical: 14,
                paddingHorizontal: 4,
                borderTopWidth: 1,
                borderColor: cores.borda,
                backgroundColor: pressed ? cores.fundo : 'transparent',
              })}
            >
              <Ionicons name={d.icone} size={24} color={cores.primaria} />
              <Text style={{ flex: 1, fontSize: 16, fontWeight: '700', color: cores.texto }}>Abrir no {d.nome}</Text>
              <Ionicons name="chevron-forward" size={20} color={cores.textoSuave} />
            </Pressable>
          ))}
          <Pressable onPress={aoFechar} style={[estilos.botaoSecundario, { borderColor: cores.borda, marginTop: 16 }]}>
            <Text style={[estilos.botaoSecundarioTexto, { color: cores.texto }]}>Cancelar</Text>
          </Pressable>
        </>
      )}
    </PainelInferior>
  );
}
