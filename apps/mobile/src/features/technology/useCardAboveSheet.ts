import { useEffect, useRef, useState } from 'react';
import type { NativeScrollEvent, View } from 'react-native';

export type CardAboveSheetOptions = {
  /** The technology open in the sheet, or null. */
  openCode: string | null;
  /** What the scroll's content adds above and below the tree. */
  paddingTop: number;
  paddingBottom: number;
  /** Left between the card and the edge it was hidden behind. */
  gap: number;
  /** Scrolls the tree with the open technology's category as the current one. */
  onReveal: (code: string, y: number) => void;
  /** The technology just opened is already in view, with the tree at rest at `y`. */
  onInView: (code: string, y: number) => void;
  /** Scrolls the tree without changing the current category. */
  onRelease: (y: number) => void;
};

/** Where to scroll for the whole card to be in view, or null when it already is. */
export function offsetToReveal(
  card: { top: number; bottom: number },
  offset: number,
  visibleHeight: number,
  gap: number,
): number | null {
  if (visibleHeight <= 0) return null;
  // Layout is measured in fractions of a point, and the web rounds the offset.
  const isWhole = card.top >= offset - 1 && card.bottom <= offset + visibleHeight + 1;
  if (isWhole) return null;

  const showsTop = Math.max(0, card.top - gap);
  const showsBottom = card.bottom + gap - visibleHeight;
  // From below, only as far as its end. From above, or taller than the view, its top.
  return card.top < offset ? showsTop : Math.min(showsTop, showsBottom);
}

/**
 * Keeps the card whose sheet is open in view above that sheet.
 *
 * The end of the tree has nowhere to scroll to, so the content grows by the
 * sheet's height (`room`) while it is open. On closing, that room stays until the
 * tree has scrolled back to its own end: taken away earlier, the tree would jump.
 */
export function useCardAboveSheet({
  openCode,
  paddingTop,
  paddingBottom,
  gap,
  onReveal,
  onInView,
  onRelease,
}: CardAboveSheetOptions) {
  const treeRef = useRef<View>(null);
  const cardRef = useRef<View>(null);
  const offset = useRef(0);
  // Where the last reveal is still scrolling to.
  const heading = useRef<number | null>(null);
  const frameHeight = useRef(0);
  const treeHeight = useRef(0);
  const [room, setRoom] = useState(0);
  // The card last brought into view, and the room its sheet took then.
  const shown = useRef<{ code: string; room: number } | null>(null);

  const ownEnd = () =>
    Math.max(0, paddingTop + treeHeight.current + paddingBottom - frameHeight.current);

  function reveal() {
    if (openCode === null || room === 0 || !treeRef.current) return;
    cardRef.current?.measureLayout(treeRef.current, (_x, cardY, _width, height) => {
      const top = paddingTop + cardY;
      const target = offsetToReveal(
        { top, bottom: top + height },
        heading.current ?? offset.current,
        frameHeight.current - room,
        gap,
      );
      // Still on its way to where the card is in view: let it get there.
      const y = target ?? heading.current;
      if (y !== null) moveTo(openCode, y);
      else onInView(openCode, offset.current);
    });
  }

  /** The view changed height at its bottom: a card that was whole in it stays whole. */
  function follow(previousVisible: number) {
    if (openCode === null || room === 0 || !treeRef.current) return;
    cardRef.current?.measureLayout(treeRef.current, (_x, y, _width, height) => {
      const card = { top: paddingTop + y, bottom: paddingTop + y + height };
      const from = heading.current ?? offset.current;
      // Not in view before: the player scrolled away from it.
      if (offsetToReveal(card, from, previousVisible, gap) !== null) return;
      const target = offsetToReveal(card, from, frameHeight.current - room, gap);
      if (target !== null) moveTo(openCode, target);
    });
  }

  function moveTo(code: string, y: number) {
    heading.current = y;
    onReveal(code, y);
  }

  function release() {
    heading.current = null;
    if (openCode !== null || room === 0) return;
    if (offset.current <= ownEnd() + 1) setRoom(0);
    else onRelease(ownEnd());
  }

  // Only opening a card brings it into view. After that the player may scroll the
  // tree under the sheet: another sheet height or a shorter view (`follow`) moves it
  // only if the card was still in view, and a render never does.
  useEffect(() => {
    const last = shown.current;
    shown.current = openCode !== null && room > 0 ? { code: openCode, room } : null;
    if (openCode === null) release();
    else if (last?.code === openCode) follow(frameHeight.current - last.room);
    else reveal();
  }, [openCode, room]);

  return {
    treeRef,
    cardRef,
    room,
    reveal,
    /** Also when the player stops the tree on its way back. */
    release,
    setSheetHeight: setRoom,
    setFrameHeight: (height: number) => {
      const previous = frameHeight.current;
      frameHeight.current = height;
      if (height < previous) follow(previous - room);
    },
    setTreeHeight: (height: number) => {
      treeHeight.current = height;
    },
    trackScroll: ({ contentOffset }: NativeScrollEvent) => {
      if (heading.current !== null) {
        const before = heading.current - offset.current;
        const left = heading.current - contentOffset.y;
        // Arrived, went past it or turned back: from here on it is the player's scroll.
        const isOnTheWay =
          Math.abs(left) > 1 && left * before > 0 && Math.abs(left) <= Math.abs(before);
        if (!isOnTheWay) heading.current = null;
      }
      offset.current = contentOffset.y;
      if (openCode === null && room > 0 && offset.current <= ownEnd() + 1) setRoom(0);
    },
  };
}
