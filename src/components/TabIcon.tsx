import { View } from 'react-native';

export type TabIconName = 'home' | 'tasks' | 'rewards' | 'metrics' | 'people';

/**
 * Íconos del menú dibujados con vistas (sin librerías nativas), en el mismo estilo redondeado del logo:
 * casita, tilde, regalo, barras y personas. `color` es el del ítem y `cut` el del fondo de la barra.
 */
export function TabIcon({ name, color, cut }: { name: TabIconName; color: string; cut: string }) {
  return (
    <View style={{ width: 26, height: 26, alignItems: 'center', justifyContent: 'center' }}>
      {name === 'home' ? <Home color={color} cut={cut} /> : null}
      {name === 'tasks' ? <Tasks color={color} /> : null}
      {name === 'rewards' ? <Gift color={color} cut={cut} /> : null}
      {name === 'metrics' ? <Bars color={color} /> : null}
      {name === 'people' ? <People color={color} /> : null}
    </View>
  );
}

function Home({ color, cut }: { color: string; cut: string }) {
  return (
    <View style={{ width: 26, height: 26, alignItems: 'center' }}>
      <View
        style={{
          position: 'absolute',
          top: 3,
          width: 14,
          height: 14,
          borderRadius: 3,
          backgroundColor: color,
          transform: [{ rotate: '45deg' }],
        }}
      />
      <View
        style={{
          position: 'absolute',
          bottom: 2,
          width: 18,
          height: 12,
          borderRadius: 4,
          backgroundColor: color,
        }}
      />
      <View
        style={{
          position: 'absolute',
          bottom: 2,
          width: 7,
          height: 8,
          borderTopLeftRadius: 3.5,
          borderTopRightRadius: 3.5,
          backgroundColor: cut,
        }}
      />
    </View>
  );
}

function Tasks({ color }: { color: string }) {
  return (
    <View
      style={{
        width: 22,
        height: 22,
        borderRadius: 7,
        borderWidth: 2.5,
        borderColor: color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        style={{
          width: 5,
          height: 10,
          marginTop: -2,
          borderRightWidth: 2.5,
          borderBottomWidth: 2.5,
          borderColor: color,
          transform: [{ rotate: '40deg' }],
        }}
      />
    </View>
  );
}

function Gift({ color, cut }: { color: string; cut: string }) {
  return (
    <View style={{ width: 24, height: 24, alignItems: 'center' }}>
      <View
        style={{
          position: 'absolute',
          top: 2,
          width: 7,
          height: 7,
          borderRadius: 4,
          borderWidth: 2,
          borderColor: color,
        }}
      />
      <View
        style={{
          position: 'absolute',
          top: 7,
          width: 24,
          height: 6,
          borderRadius: 3,
          backgroundColor: color,
        }}
      />
      <View
        style={{
          position: 'absolute',
          bottom: 1,
          width: 20,
          height: 11,
          borderBottomLeftRadius: 5,
          borderBottomRightRadius: 5,
          backgroundColor: color,
        }}
      />
      <View style={{ position: 'absolute', top: 7, bottom: 1, width: 3, backgroundColor: cut }} />
    </View>
  );
}

function Bars({ color }: { color: string }) {
  const bar = (h: number) => (
    <View style={{ width: 5.5, height: h, borderRadius: 3, backgroundColor: color }} />
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 22 }}>
      {bar(10)}
      {bar(20)}
      {bar(14)}
    </View>
  );
}

function People({ color }: { color: string }) {
  const person = (size: number, offset: number) => (
    <View style={{ alignItems: 'center', marginLeft: offset }}>
      <View
        style={{
          width: size * 0.5,
          height: size * 0.5,
          borderRadius: size,
          backgroundColor: color,
        }}
      />
      <View
        style={{
          marginTop: 1.5,
          width: size,
          height: size * 0.55,
          borderTopLeftRadius: size,
          borderTopRightRadius: size,
          borderBottomLeftRadius: 3,
          borderBottomRightRadius: 3,
          backgroundColor: color,
        }}
      />
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 22 }}>
      {person(13, 0)}
      {person(11, -4)}
    </View>
  );
}
