import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, apagarToken, definirAoExpirar, lerToken, salvarToken } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [carregando, setCarregando] = useState(true);

  const sair = useCallback(async () => {
    await apagarToken();
    setUsuario(null);
  }, []);

  // Dados do perfil (GET /me): nome, consentimento de localização e modalidades.
  const recarregar = useCallback(async () => {
    setUsuario(await api('GET', '/me'));
  }, []);

  const entrar = useCallback(async (email, senha) => {
    const { token } = await api('POST', '/auth/login', { email, senha });
    await salvarToken(token);
    await recarregar();
  }, [recarregar]);

  useEffect(() => {
    definirAoExpirar(sair);
    (async () => {
      try {
        if (await lerToken()) await recarregar();
      } catch {
        await sair();
      } finally {
        setCarregando(false);
      }
    })();
  }, [recarregar, sair]);

  return (
    <AuthContext.Provider value={{ usuario, carregando, entrar, sair, recarregar }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
