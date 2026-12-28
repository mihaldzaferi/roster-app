import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

/** Shows the photo cropper (PhotoCropper.web.tsx) and resolves with the cropped image, or null if cancelled. */
type Cropper = (uri: string) => Promise<string | null>;
let cropper: Cropper | null = null;
export function setCropper(next: Cropper | null) {
  cropper = next;
}

/**
 * Opens the photo library, then lets you crop to a square: the phone's own crop screen (move
 * and pinch to zoom), or on the web our cropper. Returns the image uri, or null if cancelled.
 */
export async function pickSquarePhoto(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.8,
  });
  if (result.canceled) return null;
  const uri = result.assets[0]?.uri ?? null;
  if (!uri || Platform.OS !== 'web') return uri;
  return cropper ? cropper(uri) : squareThumbnail(uri);
}

/** The web version saves photos with its data, so they're cropped to a small square image. */
export const PHOTO_SIZE = 384;

/** A centred square crop, for when the cropper isn't on screen. */
function squareThumbnail(uri: string, size = PHOTO_SIZE): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(img.width, img.height);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      canvas.getContext('2d')?.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => resolve(uri);
    img.src = uri;
  });
}
