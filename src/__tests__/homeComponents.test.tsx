import { fireEvent, render, screen } from '@testing-library/react-native';

import { ActionTile } from '@/components/ActionTile';
import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { MenuRow } from '@/components/MenuRow';

describe('componentes del inicio', () => {
  it('el mosaico responde al toque y es un botón accesible', async () => {
    const onPress = jest.fn();
    await render(<ActionTile icon="🎁" label="Recompensas" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Recompensas' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('la fila de opciones responde al toque', async () => {
    const onPress = jest.fn();
    await render(<MenuRow icon="✅" label="Tareas del hogar" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Tareas del hogar' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('el botón con ícono tiene nombre accesible', async () => {
    const onPress = jest.fn();
    await render(<IconButton icon="⚙️" label="Ajustes" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Ajustes' }));
    expect(onPress).toHaveBeenCalled();
  });

  it('un botón con carga o deshabilitado no responde', async () => {
    const onPress = jest.fn();
    await render(<Button title="Guardar" onPress={onPress} disabled />);
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar' }));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('existen las cuatro variantes del botón', async () => {
    await render(
      <>
        <Button title="Uno" onPress={() => undefined} />
        <Button title="Dos" variant="secondary" onPress={() => undefined} />
        <Button title="Tres" variant="ghost" onPress={() => undefined} />
        <Button title="Cuatro" variant="danger" onPress={() => undefined} />
      </>,
    );
    for (const name of ['Uno', 'Dos', 'Tres', 'Cuatro']) {
      expect(screen.getByRole('button', { name })).toBeOnTheScreen();
    }
  });
});
