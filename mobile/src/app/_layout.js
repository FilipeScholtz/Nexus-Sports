import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import AvisoServidor from '../components/AvisoServidor';
import { AuthProvider } from '../lib/auth';

export default function Layout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }} />
      <AvisoServidor />
    </AuthProvider>
  );
}
