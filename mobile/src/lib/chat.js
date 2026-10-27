import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { api } from './api';

// Intervalo de busca por mensagens novas enquanto a conversa está aberta.
const INTERVALO_MS = 4000;

// Junta mensagens novas às atuais, sem duplicar (o envio e a busca periódica podem trazer a mesma).
const juntar = (atuais, novas) => {
  const porId = new Map(atuais.map((m) => [m.id, m]));
  novas.forEach((m) => porId.set(m.id, m));
  return [...porId.values()].sort((a, b) => a.id - b.id);
};

// Estado de uma conversa (privada ou de grupo) com busca periódica e envio.
// `caminho` é a rota de mensagens na API; `aoCarregar` recebe a resposta completa (cabeçalho).
export function useChat(caminho, aoCarregar) {
  const [mensagens, setMensagens] = useState([]);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const ultimoId = useRef(0);

  const buscar = useCallback(async () => {
    try {
      const r = await api('GET', `${caminho}?depois=${ultimoId.current}`);
      aoCarregar(r);
      if (r.mensagens.length) {
        ultimoId.current = r.mensagens[r.mensagens.length - 1].id;
        setMensagens((atuais) => juntar(atuais, r.mensagens));
      }
    } catch (e) {
      setErro(e.message);
    }
  }, [caminho]);

  useFocusEffect(
    useCallback(() => {
      buscar();
      const timer = setInterval(buscar, INTERVALO_MS);
      return () => clearInterval(timer);
    }, [buscar])
  );

  async function enviar() {
    const conteudo = texto.trim();
    if (!conteudo) return;
    setErro('');
    setEnviando(true);
    try {
      const m = await api('POST', caminho, { texto: conteudo });
      setTexto('');
      setMensagens((atuais) => juntar(atuais, [m]));
    } catch (e) {
      setErro(e.message);
    } finally {
      setEnviando(false);
    }
  }

  return { mensagens, texto, setTexto, enviando, erro, enviar };
}
