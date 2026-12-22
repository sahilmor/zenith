import { ImageResponse } from 'next/og';

/** The Zenith mark: a white Z of three bars on cobalt. Kept in the middle 52%, so round masks keep it. */
export function appIcon(size: number) {
  const pad = size * 0.24;
  const bar = size * 0.13;
  const width = size - pad * 2;
  const rise = width - bar;
  const length = Math.hypot(width, rise);
  const angle = (Math.atan2(rise, width) * 180) / Math.PI;
  const line = { position: 'absolute', background: '#ffffff', height: bar } as const;
  return new ImageResponse(
    <div style={{ display: 'flex', width: '100%', height: '100%', background: '#1f3bff' }}>
      {/* The box clips the diagonal's ends flush with the bars. */}
      <div
        style={{
          display: 'flex',
          position: 'absolute',
          left: pad,
          top: pad,
          width,
          height: width,
          overflow: 'hidden',
        }}
      >
        <div style={{ ...line, left: 0, top: 0, width }} />
        <div
          style={{
            ...line,
            left: (width - length) / 2,
            top: (width - bar) / 2,
            width: length,
            transform: `rotate(-${angle}deg)`,
          }}
        />
        <div style={{ ...line, left: 0, bottom: 0, width }} />
      </div>
    </div>,
    { width: size, height: size },
  );
}
