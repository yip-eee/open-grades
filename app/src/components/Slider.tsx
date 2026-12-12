// A plain slider built on PanResponder, so it works in Expo Go and on web with no extra package.
import { useRef, useState } from 'react';
import { PanResponder, View, type LayoutChangeEvent } from 'react-native';

export function Slider({
  value,
  min = 0,
  max,
  step = 0.5,
  onChange,
  color,
  track = 'rgba(255,255,255,0.35)',
}: {
  value: number;
  min?: number;
  max: number;
  step?: number;
  onChange(v: number): void;
  color: string;
  track?: string;
}) {
  const [width, setWidth] = useState(0);
  const widthRef = useRef(0);
  const startX = useRef(0);
  const span = Math.max(max - min, 0.0001);

  const toValue = (x: number) => {
    const w = widthRef.current || 1;
    const raw = min + (Math.min(Math.max(x, 0), w) / w) * span;
    return Math.round(raw / step) * step;
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        startX.current = e.nativeEvent.locationX;
        onChangeRef.current(toValue(startX.current));
      },
      onPanResponderMove: (_e, g) => onChangeRef.current(toValue(startX.current + g.dx)),
    }),
  ).current;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const pos = width * ((Math.min(Math.max(value, min), max) - min) / span);
  return (
    <View
      {...pan.panHandlers}
      onLayout={(e: LayoutChangeEvent) => {
        widthRef.current = e.nativeEvent.layout.width;
        setWidth(e.nativeEvent.layout.width);
      }}
      style={{ height: 32, justifyContent: 'center' }}
    >
      <View pointerEvents="none" style={{ height: 4, borderRadius: 2, backgroundColor: track }}>
        <View style={{ width: pos, height: 4, borderRadius: 2, backgroundColor: color }} />
      </View>
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: pos - 11, width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: color }}
      />
    </View>
  );
}
