import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { cores, estilos } from '../lib/tema';

// Campo de senha com botão de olho para mostrar ou ocultar o texto.
export default function CampoSenha(props) {
  const [visivel, setVisivel] = useState(false);

  return (
    <View style={{ justifyContent: 'center' }}>
      <TextInput
        {...props}
        style={[estilos.campo, { paddingRight: 48 }]}
        placeholderTextColor={cores.textoSuave}
        secureTextEntry={!visivel}
        autoCapitalize="none"
      />
      <Pressable
        onPress={() => setVisivel((v) => !v)}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={visivel ? 'Ocultar senha' : 'Mostrar senha'}
        style={{ position: 'absolute', right: 14, top: 12 }}
      >
        <Ionicons name={visivel ? 'eye-off-outline' : 'eye-outline'} size={22} color={cores.textoSuave} />
      </Pressable>
    </View>
  );
}
