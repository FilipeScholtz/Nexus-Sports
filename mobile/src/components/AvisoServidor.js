import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { definirAoMudarDemora } from '../lib/api';
import { cores } from '../lib/tema';

// Faixa no topo da tela enquanto alguma requisição estiver demorando (servidor acordando).
export default function AvisoServidor() {
  const insets = useSafeAreaInsets();
  const [demorando, setDemorando] = useState(false);

  useEffect(() => {
    definirAoMudarDemora(setDemorando);
    return () => definirAoMudarDemora(() => {});
  }, []);

  if (!demorando) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        top: insets.top + 8,
        left: 16,
        right: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: cores.texto,
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
      }}
    >
      <ActivityIndicator color="#FFFFFF" />
      <Text style={{ color: '#FFFFFF', flex: 1, fontSize: 14 }}>
        Acordando o servidor, isso pode levar até 1 minuto…
      </Text>
    </View>
  );
}
