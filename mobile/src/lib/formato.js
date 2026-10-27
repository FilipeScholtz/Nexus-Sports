// Formatação e máscaras de entrada usadas pelas telas.

export const formatarDistancia = (m) => (m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);

// "15061995" -> "15/06/1995"
export const mascararData = (texto) => {
  const n = texto.replace(/\D/g, '').slice(0, 8);
  return [n.slice(0, 2), n.slice(2, 4), n.slice(4, 8)].filter(Boolean).join('/');
};

// "1830" -> "18:30"
export const mascararHora = (texto) => {
  const n = texto.replace(/\D/g, '').slice(0, 4);
  return [n.slice(0, 2), n.slice(2, 4)].filter(Boolean).join(':');
};

// "15/06/1995" -> "1995-06-15" (formato da API)
export const dataParaISO = (d) => {
  const [dia, mes, ano] = d.split('/');
  return `${ano}-${mes}-${dia}`;
};

const doisDigitos = (n) => String(n).padStart(2, '0');

// Datas do servidor vêm do SQLite em UTC: "2026-10-27 01:15:00".
const dataDoServidor = (texto) => new Date(`${texto.replace(' ', 'T')}Z`);

// Hora local da mensagem: "22:15".
export function formatarHora(criadoEm) {
  const d = dataDoServidor(criadoEm);
  return `${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;
}

// Na lista de conversas: hora se for hoje, senão dia/mês ("26/10").
export function formatarQuando(criadoEm) {
  const d = dataDoServidor(criadoEm);
  if (d.toDateString() === new Date().toDateString()) return formatarHora(criadoEm);
  return `${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}`;
}

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

// "2026-11-08T16:00" -> "sáb, 08/11 às 16:00"
export function formatarDataHora(iso) {
  const [data, hora = ''] = iso.split('T');
  const [ano, mes, dia] = data.split('-').map(Number);
  const semana = DIAS[new Date(ano, mes - 1, dia).getDay()];
  return `${semana}, ${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')} às ${hora.slice(0, 5)}`;
}
