import { createContext, useCallback, useContext, useEffect, useRef, type ComponentRef } from 'react';
import {
  Keyboard,
  Platform,
  ScrollView,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
  TextInput,
} from 'react-native';
import type { EmitterSubscription } from 'react-native';
import { focusedInputScrollDelta } from '../lib/keyboardLayout';

type InputInstance = ComponentRef<typeof TextInput>;
type ScrollInstance = ComponentRef<typeof ScrollView>;
const FocusScrollContext = createContext<{
  focus: (input: InputInstance) => void;
  blur: (input: InputInstance) => void;
} | null>(null);

export function useRevealFocusedInput() {
  return useContext(FocusScrollContext);
}

export function KeyboardAwareScrollView({ children, onScroll, onLayout, ...props }: ScrollViewProps) {
  const scroll = useRef<ScrollInstance>(null);
  const focused = useRef<InputInstance | null>(null);
  const offset = useRef(0);
  const frame = useRef<number | null>(null);
  const subscription = useRef<EmitterSubscription | null>(null);

  const reveal = useCallback(() => {
    const container = scroll.current;
    const input = focused.current;
    if (!container || !input || !input.isFocused()) return;
    container.measureInWindow((_x, viewportY, _width, viewportHeight) => {
      input.measureInWindow((_inputX, inputY, _inputWidth, inputHeight) => {
        if (!focused.current?.isFocused() || viewportHeight <= 0) return;
        const delta = focusedInputScrollDelta(viewportY, viewportHeight, inputY, inputHeight);
        if (Math.abs(delta) > 1) {
          container.scrollTo({ y: Math.max(0, offset.current + delta), animated: true });
        }
      });
    });
  }, []);

  const scheduleReveal = useCallback(() => {
    if (frame.current != null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      reveal();
    });
  }, [reveal]);

  useEffect(() => () => {
    subscription.current?.remove();
    if (frame.current != null) cancelAnimationFrame(frame.current);
  }, []);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = event.nativeEvent.contentOffset.y;
    onScroll?.(event);
  };
  const handleLayout = (event: LayoutChangeEvent) => {
    onLayout?.(event);
    if (focused.current?.isFocused() && Keyboard.isVisible()) scheduleReveal();
  };

  return (
    <FocusScrollContext.Provider value={{
      focus: (input) => {
        focused.current = input;
        if (!subscription.current) {
          const event = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
          subscription.current = Keyboard.addListener(event, scheduleReveal);
        }
        scheduleReveal();
      },
      blur: (input) => {
        if (focused.current !== input) return;
        focused.current = null;
        subscription.current?.remove();
        subscription.current = null;
        if (frame.current != null) cancelAnimationFrame(frame.current);
      },
    }}>
      <ScrollView
        {...props}
        ref={scroll}
        onScroll={handleScroll}
        onLayout={handleLayout}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </FocusScrollContext.Provider>
  );
}
