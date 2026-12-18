import { useMemo } from 'react';
import { View } from 'react-native';

import { qrMatrix } from '@/features/invite/qr';

const QUIET_ZONE = 4; // módulos en blanco alrededor (parte del estándar del QR)

/** QR dibujado con vistas (sin librerías nativas). Oscuro sobre claro en los dos modos para que la cámara lo lea. */
export function QrCode({
  value,
  size = 220,
  label,
}: {
  value: string;
  size?: number;
  label: string;
}) {
  const matrix = useMemo(() => qrMatrix(value), [value]);
  const cell = Math.floor(size / (matrix.length + QUIET_ZONE * 2));
  const side = cell * (matrix.length + QUIET_ZONE * 2);

  return (
    <View
      accessible
      accessibilityLabel={label}
      testID="qr-code"
      className="items-center justify-center rounded-2xl bg-qr-paper"
      style={{ width: side, height: side }}
    >
      {matrix.map((row, y) => (
        <View key={y} className="flex-row">
          {row.map((dark, x) => (
            <View
              key={x}
              className={dark ? 'bg-qr-ink' : 'bg-qr-paper'}
              style={{ width: cell, height: cell }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}
