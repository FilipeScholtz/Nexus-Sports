import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

// Abre a galeria, permite recortar e devolve a imagem reduzida (800 px de largura)
// em JPEG base64, pronta para enviar à API; null se o usuário cancelar.
export async function escolherFoto(aspecto = [1, 1]) {
  const r = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: aspecto,
  });
  if (r.canceled) return null;
  const contexto = ImageManipulator.manipulate(r.assets[0].uri);
  contexto.resize({ width: 800 });
  const imagem = await contexto.renderAsync();
  const salva = await imagem.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
  return salva.base64;
}
