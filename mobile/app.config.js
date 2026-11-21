// Completa o app.json com a chave do Google Maps (Android), lida de uma variável de ambiente do EAS
// para não ficar no repositório. A chave acaba embutida no APK; a proteção real é restringi-la
// ao pacote e ao SHA-1 do app no Google Cloud.
export default ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    ['react-native-maps', { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY }],
  ],
});
