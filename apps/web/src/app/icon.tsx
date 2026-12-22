import { appIcon } from '@/lib/app-icon';

export function generateImageMetadata() {
  return [192, 512].map((size) => ({
    id: String(size),
    size: { width: size, height: size },
    contentType: 'image/png',
  }));
}

export default async function Icon({ id }: Readonly<{ id: Promise<string> }>) {
  return appIcon(Number(await id));
}
