import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import Ionicons from '@expo/vector-icons/Ionicons';
import { cores } from '../lib/tema';

// Chave do Maps JavaScript API (chave de demonstração do Google, para testes e protótipos).
const CHAVE = process.env.EXPO_PUBLIC_GOOGLE_MAPS_JS_KEY;

// Página com o Google Maps (API JavaScript). Conversa com o app por mensagens:
// página -> app: {tipo:'pronto'|'local'|'falha'}; app -> página: definirLocais(...) e focar(...).
const pagina = (centro, minhaPosicao) => `<!doctype html>
<html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<style>html,body,#mapa{margin:0;height:100%;width:100%;}</style>
</head><body><div id="mapa"></div>
<script>
  const enviar = (msg) => window.ReactNativeWebView.postMessage(JSON.stringify(msg));
  let mapa, marcadores = [];
  // Chamada pelo Google quando a chave é recusada (inválida, expirada ou limite diário atingido).
  window.gm_authFailure = () => enviar({ tipo: 'falha' });
  window.iniciar = () => {
    mapa = new google.maps.Map(document.getElementById('mapa'), {
      center: ${JSON.stringify(centro)}, zoom: 13,
      disableDefaultUI: true, zoomControl: true, clickableIcons: false, gestureHandling: 'greedy',
    });
    ${minhaPosicao ? `new google.maps.Marker({ map: mapa, position: ${JSON.stringify(minhaPosicao)}, zIndex: 1,
      icon: { path: google.maps.SymbolPath.CIRCLE, scale: 8, fillColor: '#2563EB', fillOpacity: 1,
              strokeColor: '#FFFFFF', strokeWeight: 3 } });` : ''}
    enviar({ tipo: 'pronto' });
  };
  window.definirLocais = (locais) => {
    marcadores.forEach((m) => m.setMap(null));
    marcadores = locais.map((l) => {
      const m = new google.maps.Marker({ map: mapa, position: { lat: l.latitude, lng: l.longitude }, title: l.nome, zIndex: 2,
        icon: { path: google.maps.SymbolPath.CIRCLE, scale: 10, fillColor: '${cores.primaria}', fillOpacity: 1,
                strokeColor: '#FFFFFF', strokeWeight: 3 } });
      m.addListener('click', () => enviar({ tipo: 'local', id: l.id }));
      return m;
    });
  };
  window.focar = (lat, lng) => { mapa.panTo({ lat, lng }); mapa.setZoom(15); };
</script>
<script async src="https://maps.googleapis.com/maps/api/js?key=${CHAVE}&loading=async&callback=iniciar"
  onerror="enviar({ tipo: 'falha' })"></script>
</body></html>`;

// Mapa dos locais esportivos. `ref.current.focar(local)` centraliza o mapa num local.
const MapaGoogle = forwardRef(function MapaGoogle({ centro, minhaPosicao, locais, aoTocarLocal }, ref) {
  const webview = useRef(null);
  const [pronto, setPronto] = useState(false);
  const [falhou, setFalhou] = useState(!CHAVE);
  // A página só é montada uma vez por centro; marcadores e foco vão por injeção de JavaScript.
  const [html] = useState(() => pagina(centro, minhaPosicao));

  const executar = (codigo) => webview.current?.injectJavaScript(`${codigo}; true;`);

  useEffect(() => {
    if (!pronto) return;
    const dados = locais.map(({ id, nome, latitude, longitude }) => ({ id, nome, latitude, longitude }));
    executar(`window.definirLocais(${JSON.stringify(dados)})`);
  }, [pronto, locais]);

  useImperativeHandle(ref, () => ({
    focar: (l) => pronto && executar(`window.focar(${Number(l.latitude)}, ${Number(l.longitude)})`),
  }), [pronto]);

  function aoReceber(evento) {
    let msg;
    try {
      msg = JSON.parse(evento.nativeEvent.data);
    } catch {
      return;
    }
    if (msg.tipo === 'pronto') setPronto(true);
    if (msg.tipo === 'falha') setFalhou(true);
    if (msg.tipo === 'local') aoTocarLocal?.(msg.id);
  }

  if (falhou) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF4EC', padding: 16 }}>
        <Ionicons name="map-outline" size={32} color={cores.primaria} />
        <Text style={{ color: cores.texto, textAlign: 'center', marginTop: 8 }}>
          Mapa indisponível no momento. A lista abaixo continua funcionando.
        </Text>
      </View>
    );
  }

  return (
    <WebView
      ref={webview}
      originWhitelist={['*']}
      source={{ html, baseUrl: 'https://nexussports.app' }}
      onMessage={aoReceber}
      onError={() => setFalhou(true)}
      javaScriptEnabled
      style={{ flex: 1 }}
    />
  );
});

export default MapaGoogle;
