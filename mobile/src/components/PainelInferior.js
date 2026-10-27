import { useEffect, useRef } from 'react';
import { Animated, KeyboardAvoidingView, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cores } from '../lib/tema';

// Painel que sobe da parte de baixo da tela, com fundo escurecido.
// Fecha ao tocar fora, no botão Voltar do Android ou por aoFechar.
export default function PainelInferior({ visivel, aoFechar, children }) {
  const insets = useSafeAreaInsets();
  const deslocamento = useRef(new Animated.Value(400)).current;

  useEffect(() => {
    if (!visivel) return;
    deslocamento.setValue(400);
    Animated.timing(deslocamento, { toValue: 0, duration: 220, useNativeDriver: true }).start();
  }, [visivel]);

  return (
    <Modal visible={visivel} transparent animationType="fade" onRequestClose={aoFechar}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.5)' }} onPress={aoFechar} accessibilityLabel="Fechar" />
        <Animated.View
          style={{
            backgroundColor: cores.superficie,
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            paddingHorizontal: 20,
            paddingTop: 10,
            paddingBottom: insets.bottom + 16,
            transform: [{ translateY: deslocamento }],
          }}
        >
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: cores.borda, marginBottom: 16 }} />
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
