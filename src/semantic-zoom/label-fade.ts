import gsap from 'gsap';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';

/*
 * Labels fade in and out instead of popping, like the names on a map. The
 * opacity is set on the text directly, so a fade re-renders nothing.
 *
 * Fades do not follow `enableAnimations`: that setting stops things from
 * moving (layout and camera transitions), and a short change of opacity moves
 * nothing, while popping labels are just as distracting without animations.
 * They have their own duration, and 0 switches them off.
 */

/** The part of a troika (drei) Text that a fade changes. */
type FadeTarget = { fillOpacity: number; outlineOpacity: number };

/**
 * Fades a label in while `shown` and out after. `rendered` tells whether to
 * draw it at all (it stays drawn while fading out); `textRef` goes to the <Text>.
 * With a `duration` of 0 the label is drawn exactly while shown.
 */
export function useLabelFade(shown: boolean, duration: number) {
  const fade = useRef({ opacity: shown && duration <= 0 ? 1 : 0, target: null as FadeTarget | null });
  const [fadingOut, setFadingOut] = useState(false);
  const [wasShown, setWasShown] = useState(shown);
  // Once hidden, the label stays drawn from this very render on until it faded out.
  if (wasShown !== shown) {
    setWasShown(shown);
    setFadingOut(!shown && duration > 0);
  }

  const apply = useCallback(() => {
    const { target, opacity } = fade.current;
    if (!target) return;
    target.fillOpacity = opacity;
    target.outlineOpacity = opacity;
  }, []);

  const textRef = useCallback(
    (target: FadeTarget | null) => {
      fade.current.target = target;
      apply();
    },
    [apply]
  );

  // A layout effect, so a label shown without a fade is never drawn for a frame at the old opacity.
  useLayoutEffect(() => {
    const goal = shown ? 1 : 0;
    const state = fade.current;
    if (duration <= 0 || state.opacity === goal) {
      state.opacity = goal;
      apply();
      setFadingOut(false);
      return;
    }
    const tween = gsap.to(state, {
      opacity: goal,
      duration: duration * Math.abs(goal - state.opacity),
      ease: 'none',
      onUpdate: apply,
      onComplete: () => setFadingOut(false),
    });
    return () => {
      tween.kill();
    };
  }, [shown, duration, apply]);

  return { rendered: shown || fadingOut, textRef };
}
