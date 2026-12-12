import { avatarColor } from "@/lib/avatars";
import { Avatar } from "@/types/game";

interface PlayerAvatarProps {
  avatar?: Avatar | null;
  size?: number;
  highlight?: boolean;
  className?: string;
  id?: string;
}

export default function PlayerAvatar({ avatar, size = 40, highlight = false, className = "", id }: PlayerAvatarProps) {
  if (!avatar) return null;
  return (
    <div
      id={id}
      role="img"
      aria-label={avatar.emoji}
      className={`flex shrink-0 select-none items-center justify-center rounded-full shadow-md transition-transform duration-300 ${
        highlight ? "z-10 scale-125 ring-4 ring-primary" : "ring-2 ring-white/70"
      } ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: avatarColor(avatar),
        fontSize: size * 0.6,
        lineHeight: 1,
      }}
    >
      {avatar.emoji}
    </div>
  );
}
