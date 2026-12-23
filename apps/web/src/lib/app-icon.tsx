import { ImageResponse } from 'next/og';
import { cardPath, markPath } from '@/components/common/logo';

/** The app icon: the mark in white on cobalt. It stays in the middle 56%, so round masks keep it. */
export function appIcon(size: number) {
  const mark = size * 0.56;
  return new ImageResponse(
    <div
      style={{
        display: 'flex',
        width: '100%',
        height: '100%',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#1f3bff',
      }}
    >
      <svg width={mark} height={mark} viewBox="0 0 64 64" fill="#ffffff">
        <path d={markPath} />
        <path d={cardPath} />
      </svg>
    </div>,
    { width: size, height: size },
  );
}
