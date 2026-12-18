// La librería exporta `qrcode` como valor por defecto y con nombre; se usa el por defecto.
// eslint-disable-next-line import/no-named-as-default
import qrcode from 'qrcode-generator';

/** Matriz del QR (true = módulo oscuro). Corrección de errores media: aguanta un poco de suciedad en la pantalla. */
export function qrMatrix(text: string): boolean[][] {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  return Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, col) => qr.isDark(row, col)),
  );
}
