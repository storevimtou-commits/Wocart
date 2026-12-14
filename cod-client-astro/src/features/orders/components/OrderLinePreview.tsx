import { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import { getOrder } from "@/features/orders/api";
import type { OrderListItem, OrderProduct } from "@/features/orders/types";

const AT_ONCE = 4;
const known = new Map<string, Promise<OrderProduct[]>>();
const waiting: (() => void)[] = [];
let running = 0;

function next() {
  if (running >= AT_ONCE) return;
  const start = waiting.shift();
  if (!start) return;
  running += 1;
  start();
}

function linesOf(order: OrderListItem): Promise<OrderProduct[]> {
  const key = `${order.id}:${order.updatedAt}`;
  const cached = known.get(key);
  if (cached) return cached;
  const lines = new Promise<OrderProduct[]>((resolve, reject) => {
    waiting.push(() => {
      getOrder(order.id)
        .then((detail) => resolve(detail.products ?? []))
        .catch(reject)
        .finally(() => {
          running -= 1;
          next();
        });
    });
    next();
  });
  lines.catch(() => known.delete(key));
  known.set(key, lines);
  return lines;
}

function useOrderLines(order: OrderListItem) {
  const [lines, setLines] = useState<OrderProduct[] | null>(null);
  useEffect(() => {
    let live = true;
    linesOf(order)
      .then((found) => live && setLines(found))
      .catch(() => live && setLines([]));
    return () => {
      live = false;
    };
  }, [order.id, order.updatedAt]);
  return lines;
}

function Thumb({ line, size }: { line: OrderProduct | undefined; size: string }) {
  const [broken, setBroken] = useState(false);
  const url = line?.image?.url;
  if (!url || broken) {
    return (
      <span className={`flex ${size} shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground`}>
        <ImageOff size={14} aria-hidden="true" />
      </span>
    );
  }
  return <img src={url} alt={line.productName} loading="lazy" decoding="async" onError={() => setBroken(true)} className={`${size} shrink-0 rounded-md object-cover`} />;
}

export function OrderLinePreview({ order, compact = false }: { order: OrderListItem; compact?: boolean }) {
  const lines = useOrderLines(order);
  const size = compact ? "size-12" : "size-14";
  if (lines === null) return <span className={`block ${size} shrink-0 animate-pulse rounded-md bg-muted`} aria-hidden="true" />;
  const first = lines[0];
  const more = lines.length - 1;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="relative shrink-0">
        <Thumb line={first} size={size} />
        {more > 0 && (
          <span className="absolute -bottom-1 -end-1 rounded-full bg-foreground px-1.5 text-[10px] font-semibold leading-4 text-background tabular-nums">+{more}</span>
        )}
      </span>
      {first && !compact && (
        <span className="min-w-0 text-xs">
          <span className="block max-w-44 truncate text-foreground">{first.variantLabel ?? first.productName}</span>
          {first.quantity > 1 && <span className="block tabular-nums text-muted-foreground">×{first.quantity}</span>}
        </span>
      )}
    </span>
  );
}
