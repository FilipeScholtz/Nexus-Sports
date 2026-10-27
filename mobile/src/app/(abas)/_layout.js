import { Redirect, Tabs } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAuth } from '../../lib/auth';
import { cores } from '../../lib/tema';

const icone = (nome) => ({ color, size }) => <Ionicons name={nome} size={size} color={color} />;

export default function LayoutAbas() {
  const { usuario } = useAuth();
  if (!usuario) return <Redirect href="/login" />;

  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: cores.primaria }}>
      <Tabs.Screen name="mapa" options={{ title: 'Mapa', tabBarIcon: icone('map-outline') }} />
      <Tabs.Screen name="praticantes" options={{ title: 'Praticantes', tabBarIcon: icone('people-outline') }} />
      <Tabs.Screen name="grupos" options={{ title: 'Grupos', tabBarIcon: icone('calendar-outline') }} />
      <Tabs.Screen name="perfil" options={{ title: 'Perfil', tabBarIcon: icone('person-outline') }} />
    </Tabs>
  );
}
