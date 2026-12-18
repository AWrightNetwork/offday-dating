// Keeps a field and what opens under it (city suggestions) above the keyboard. A screen whose ScrollView holds
// such fields provides `revealAboveKeyboard(scrollRef)`; a field calls the function from context with its own view.
// Without a provider it does nothing, so a field can sit anywhere.
import { createContext, useContext, type RefObject } from 'react';
import type { HostInstance, ScrollViewInstance } from 'react-native';

type RevealFn = (node: HostInstance | null) => void;
export const RevealContext = createContext<RevealFn | null>(null);

/** Space kept between the bottom of the revealed view and the top of the keyboard. */
export const REVEAL_GAP = 16;

export function revealAboveKeyboard(scroller: RefObject<ScrollViewInstance | null>): RevealFn {
  return (node) => {
    if (!node || !scroller.current) return;
    // Measures the view against the keyboard's top edge and scrolls only as far as needed (never above the top).
    scroller.current.scrollResponderScrollNativeHandleToKeyboard(node, REVEAL_GAP, true);
  };
}

const NOTHING: RevealFn = () => {};
export function useReveal(): RevealFn {
  return useContext(RevealContext) ?? NOTHING;
}
