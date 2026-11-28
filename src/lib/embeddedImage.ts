import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { ImagePickerAsset } from 'expo-image-picker';
import { DEFAULT_GROUP_IMAGE_SIZE, isGroupImage } from './groupDetails';

export async function prepareEmbeddedImage(asset: ImagePickerAsset, maxSize = DEFAULT_GROUP_IMAGE_SIZE): Promise<string> {
  const png = asset.mimeType === 'image/png' || asset.fileName?.toLowerCase().endsWith('.png');
  const context = ImageManipulator.manipulate(asset.uri, {
    maxWidth: maxSize, maxHeight: maxSize,
  });
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({ format: png ? SaveFormat.PNG : SaveFormat.JPEG, compress: 0.85, base64: true });
  if (!saved.base64) throw new Error('The image could not be encoded.');
  const data = `data:image/${png ? 'png' : 'jpeg'};base64,${saved.base64}`;
  if (!isGroupImage(data)) throw new Error('The image is too large to save. Please choose another image.');
  return data;
}
