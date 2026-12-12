import PlayerAvatar from "@/components/Avatar/PlayerAvatar";
import { AVATAR_COLORS, AVATAR_EMOJI_PAGES, AVATAR_EMOJIS } from "@/lib/avatars";
import { Avatar } from "@/types/game";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

// How long to wait for the server to confirm a pick before showing its avatar again.
const PENDING_TIMEOUT_MS = 5000;

interface AvatarPickerProps {
  name: string;
  avatar?: Avatar | null;
  onChange: (avatar: Avatar) => void;
}

export default function AvatarPicker({ name, avatar, onChange }: AvatarPickerProps) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState<Avatar>(() => avatar ?? { emoji: AVATAR_EMOJIS[0], color: "slate" });
  // Last avatar sent to the server; older server replies are ignored until this one comes back.
  const pendingRef = useRef<Avatar | null>(null);
  const pendingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const avatarRef = useRef(avatar);
  avatarRef.current = avatar;

  const clearPending = () => {
    pendingRef.current = null;
    if (pendingTimerRef.current) clearTimeout(pendingTimerRef.current);
    pendingTimerRef.current = null;
  };

  useEffect(() => clearPending, []);

  useEffect(() => {
    if (!avatar) return;
    const pending = pendingRef.current;
    if (pending) {
      if (pending.emoji !== avatar.emoji || pending.color !== avatar.color) return;
      clearPending();
    }
    setCurrent(avatar);
  }, [avatar?.emoji, avatar?.color]);

  const choose = (next: Avatar) => {
    if (next.emoji === current.emoji && next.color === current.color) return;
    clearPending();
    pendingRef.current = next;
    // If the pick is lost or rejected, stop waiting and show what the server has.
    pendingTimerRef.current = setTimeout(() => {
      clearPending();
      if (avatarRef.current) setCurrent(avatarRef.current);
    }, PENDING_TIMEOUT_MS);
    setCurrent(next);
    onChange(next);
  };

  const scrollerRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(() =>
    Math.max(
      0,
      AVATAR_EMOJI_PAGES.findIndex((p) => p.emojis.includes(current.emoji))
    )
  );

  const pageRef = useRef(page);
  pageRef.current = page;
  // Page a dot or arrow is animating to; in-between scroll positions are ignored until it arrives.
  const targetPageRef = useRef<number | null>(null);

  // Start on the current emoji's page, and stay on it if the width changes (late layout, rotation).
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const snapToPage = () => {
      scroller.scrollLeft = pageRef.current * scroller.clientWidth;
    };
    snapToPage();
    const observer = new ResizeObserver(snapToPage);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, []);

  const goToPage = (index: number) => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const next = Math.min(Math.max(index, 0), AVATAR_EMOJI_PAGES.length - 1);
    const atTarget = Math.abs(scroller.scrollLeft - next * scroller.clientWidth) < 2;
    targetPageRef.current = atTarget ? null : next;
    scroller.scrollTo({ left: next * scroller.clientWidth, behavior: "smooth" });
    setPage(next);
  };

  const onScroll = () => {
    const scroller = scrollerRef.current;
    if (!scroller || scroller.clientWidth === 0) return;
    const visiblePage = Math.round(scroller.scrollLeft / scroller.clientWidth);
    if (targetPageRef.current !== null) {
      const arrived = Math.abs(scroller.scrollLeft - targetPageRef.current * scroller.clientWidth) < 2;
      if (!arrived) return;
      targetPageRef.current = null;
    }
    setPage(visiblePage);
  };

  // A swipe or wheel takes over from any dot/arrow animation still running.
  const cancelTarget = () => {
    targetPageRef.current = null;
  };

  const arrowClass =
    "hidden size-9 shrink-0 items-center justify-center rounded-full bg-secondary-300 text-foreground hover:shadow-md disabled:opacity-30 disabled:hover:shadow-none sm:flex";

  return (
    <div id="avatarPicker" className="flex flex-col items-center gap-4 rounded-xl border-4 p-4">
      <div className="flex w-full flex-row items-center justify-center gap-4">
        <PlayerAvatar id="avatarPreview" avatar={current} size={80} />
        <p id="avatarPlayerName" className="min-w-0 truncate text-3xl font-bold text-foreground">
          {name}
        </p>
      </div>

      <div className="flex w-full flex-col items-center gap-2">
        <p id="avatarPageLabel" className="text-sm font-semibold uppercase tracking-wide text-secondary-900">
          {t(AVATAR_EMOJI_PAGES[page].label)}
        </p>
        <div className="flex w-full flex-row items-center gap-2">
          <button
            type="button"
            id="avatarPrevPage"
            aria-label={t("Previous")}
            className={arrowClass}
            disabled={page === 0}
            onClick={() => goToPage(page - 1)}
          >
            <ChevronLeft />
          </button>
          <div
            ref={scrollerRef}
            onScroll={onScroll}
            onPointerDown={cancelTarget}
            onTouchStart={cancelTarget}
            onWheel={cancelTarget}
            onScrollEnd={() => {
              cancelTarget();
              onScroll();
            }}
            className="flex w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {AVATAR_EMOJI_PAGES.map((emojiPage, pageIndex) => (
              <div
                key={emojiPage.label}
                role="group"
                aria-label={t(emojiPage.label)}
                className="flex w-full shrink-0 snap-center justify-center"
              >
                <div className="grid grid-cols-6 gap-2 sm:grid-cols-8">
                  {emojiPage.emojis.map((emoji, i) => (
                    <button
                      key={emoji}
                      id={`avatarEmoji${pageIndex}-${i}`}
                      type="button"
                      aria-label={emoji}
                      aria-pressed={current.emoji === emoji}
                      tabIndex={pageIndex === page ? 0 : -1}
                      className={`flex size-11 items-center justify-center rounded-lg bg-secondary-300 text-2xl hover:shadow-md ${
                        current.emoji === emoji ? "border-2 border-sky-600" : ""
                      }`}
                      onClick={() => choose({ ...current, emoji })}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            id="avatarNextPage"
            aria-label={t("Next")}
            className={arrowClass}
            disabled={page === AVATAR_EMOJI_PAGES.length - 1}
            onClick={() => goToPage(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
        <div className="flex flex-row gap-1">
          {AVATAR_EMOJI_PAGES.map((emojiPage, pageIndex) => (
            <button
              key={emojiPage.label}
              type="button"
              id={`avatarPageDot${pageIndex}`}
              aria-label={t(emojiPage.label)}
              aria-current={pageIndex === page}
              className="flex size-6 items-center justify-center"
              onClick={() => goToPage(pageIndex)}
            >
              <span
                className={`block rounded-full transition-all ${
                  pageIndex === page ? "h-2 w-5 bg-sky-600" : "size-2 bg-secondary-500"
                }`}
              />
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-6 gap-3 sm:grid-cols-12 sm:gap-2">
        {Object.entries(AVATAR_COLORS).map(([colorName, hex]) => (
          <button
            key={colorName}
            id={`avatarColor-${colorName}`}
            type="button"
            aria-label={colorName}
            aria-pressed={current.color === colorName}
            className={`size-8 rounded-full hover:shadow-md ${
              current.color === colorName ? "ring-4 ring-sky-600 ring-offset-2" : ""
            }`}
            style={{ backgroundColor: hex }}
            onClick={() => choose({ ...current, color: colorName })}
          />
        ))}
      </div>
    </div>
  );
}
