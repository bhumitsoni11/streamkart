import imageCompression from 'browser-image-compression';
import { apiPost } from './api';

export const uploadImage = async (file, category = 'profile_avatar', entityId = '') => {
  if (!file) throw new Error('No file provided');

  try {
    const options = {
      maxSizeMB: 0.5,
      maxWidthOrHeight: 1200,
      useWebWorker: true,
      fileType: 'image/webp',
    };

    const compressedFile = await imageCompression(file, options);
    const formData = new FormData();
    formData.append('file', compressedFile, `${Date.now()}.webp`);
    formData.append('category', category);
    if (entityId) {
      formData.append('entityId', entityId);
    }

    const res = await apiPost('/storage/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });

    return res?.data?.publicUrl || res?.data?.objectKey || '';
  } catch (error) {
    console.error('Error uploading file:', error);
    throw new Error('Failed to upload image to storage', { cause: error });
  }
};
