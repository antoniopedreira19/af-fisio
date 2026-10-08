import Image from "next/image";

import { cn } from "@/lib/utils";

export function LogoMark({
  className,
  size = 36,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-full bg-white ring-1 ring-black/5",
        className,
      )}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <Image
        src="/logo-af.jpg"
        alt=""
        width={size}
        height={size}
        priority
        className="size-full object-cover"
      />
    </span>
  );
}
