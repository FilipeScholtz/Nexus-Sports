import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useAuth } from '../lib/auth';
import { foiMarcado } from '../lib/preferencias';
import { cores } from '../lib/tema';

// Decide a primeira tela: login -> esportes favoritos -> consentimento -> abas.
export default function Entrada() {
  const { usuario, carregando } = useAuth();
  const [destino, setDestino] = useState(null);

  useEffect(() => {
    if (carregando) return;
    (async () => {
      if (!usuario) return setDestino('/login');
      if (usuario.modalidades.length === 0 && !(await foiMarcado('pulouEsportes', usuario.id))) {
        return setDestino('/esportes');
      }
      if (!usuario.compartilha_localizacao && !(await foiMarcado('respondeuConsentimento', usuario.id))) {
        return setDestino('/consentimento');
      }
      setDestino('/mapa');
    })();
  }, [carregando, usuario]);

  if (!destino) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: cores.fundo }}>
        <ActivityIndicator size="large" color={cores.primaria} />
      </View>
    );
  }
  return <Redirect href={destino} />;
}
