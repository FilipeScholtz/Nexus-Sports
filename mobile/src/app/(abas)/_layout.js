import { useEffect, useState } from 'react';
import { Redirect, Tabs } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { cores } from '../../lib/tema';

const icone = (nome) => ({ color, size }) => <Ionicons name={nome} size={size} color={color} />;

// Intervalo de atualização do selo de mensagens não lidas.
const INTERVALO_SELO_MS = 10000;

export default function LayoutAbas() {
  const { usuario } = useAuth();
  const [naoLidas, setNaoLidas] = useState(0);

  useEffect(() => {
    if (!usuario) return;
    const buscar = () => api('GET', '/conversas/nao-lidas').then((r) => setNaoLidas(r.total)).catch(() => {});
    buscar();
    const timer = setInterval(buscar, INTERVALO_SELO_MS);
    return () => clearInterval(timer);
  }, [usuario?.id]);

  if (!usuario) return <Redirect href="/login" />;

  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: cores.primaria }}>
      <Tabs.Screen name="mapa" options={{ title: 'Mapa', tabBarIcon: icone('map-outline') }} />
      <Tabs.Screen name="praticantes" options={{ title: 'Praticantes', tabBarIcon: icone('people-outline') }} />
      <Tabs.Screen name="grupos" options={{ title: 'Grupos', tabBarIcon: icone('calendar-outline') }} />
      <Tabs.Screen
        name="mensagens"
        options={{
          title: 'Mensagens',
          tabBarIcon: icone('chatbubbles-outline'),
          tabBarBadge: naoLidas > 0 ? naoLidas : undefined,
          tabBarBadgeStyle: { backgroundColor: cores.primaria },
        }}
      />
      <Tabs.Screen name="perfil" options={{ title: 'Perfil', tabBarIcon: icone('person-outline') }} />
    </Tabs>
  );
}
