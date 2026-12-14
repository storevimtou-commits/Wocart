import { useEffect, useMemo, useRef, useState } from "react";
import { ImageOff, Images, Phone } from "lucide-react";
import { useExtension } from "wocart:dashboard";
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Select, Skeleton, makeT } from "wocart:dashboard/ui";
import { messages, stageLabels } from "./messages";

type Stage = keyof (typeof stageLabels)["en"];
type Locale = keyof typeof messages;

interface ListedOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  phone: string;
  wilaya: string | null;
  commune: string | null;
  deliveryType: "home" | "stop_desk";
  price: number;
  deliveryFee: number;
  codAmount: number | null;
  stage: Stage;
  createdAt: string;
}

interface Line {
  id: string;
  productName: string;
  variantLabel: string | null;
  quantity: number;
  image?: { url: string } | null;
}

interface ListPage {
  data: ListedOrder[];
  nextCursor: string | null;
}

type Lines = { state: "loading" } | { state: "failed" } | { state: "ready"; lines: Line[] };

const FILTERS = {
  all: [],
  to_confirm: ["new", "unreachable"],
  to_prepare: ["confirmed", "preparing"],
  to_ship: ["ready_to_ship", "handoff_pending"],
  on_the_way: ["in_transit", "out_for_delivery"],
  delivered: ["delivered"],
  returns: ["returning", "returned", "delivery_cancelled"],
  cancelled: ["cancelled"],
} as const satisfies Record<string, readonly Stage[]>;
type Filter = keyof typeof FILTERS;

const TONE: Partial<Record<Stage, "neutral" | "success" | "warning" | "attention" | "critical" | "info" | "brand">> = {
  new: "brand",
  unreachable: "warning",
  confirmed: "info",
  preparing: "info",
  ready_to_ship: "info",
  handoff_pending: "attention",
  in_transit: "info",
  out_for_delivery: "info",
  delivered: "success",
  returning: "warning",
  returned: "critical",
  delivery_cancelled: "critical",
  cancelled: "neutral",
};

const AT_ONCE = 4;

export default function OrderPhotosScreen() {
  const extension = useExtension();
  const locale = extension.locale as Locale;
  const t = useMemo(() => makeT(messages[locale], messages.en, locale), [locale]);
  const [filter, setFilter] = useState<Filter>("all");
  const [orders, setOrders] = useState<ListedOrder[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<Record<string, Lines>>({});
  const run = useRef(0);

  const money = (amount: number) => `${new Intl.NumberFormat(locale === "ar" ? "ar-DZ" : "fr-DZ").format(amount)} DA`;
  const when = (iso: string) => new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ" : locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

  const readLines = async (batch: ListedOrder[], current: number) => {
    setLines((known) => ({ ...known, ...Object.fromEntries(batch.map((order) => [order.id, { state: "loading" } as Lines])) }));
    const queue = [...batch];
    const worker = async () => {
      for (let order = queue.shift(); order; order = queue.shift()) {
        let result: Lines;
        try {
          const detail = await extension.api<{ data: { products?: Line[] } }>(`/api/orders/${encodeURIComponent(order.id)}`);
          result = { state: "ready", lines: detail.data.products ?? [] };
        } catch {
          result = { state: "failed" };
        }
        if (run.current !== current) return;
        const id = order.id;
        setLines((known) => ({ ...known, [id]: result }));
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, worker));
  };

  const load = async (from: string | null) => {
    const current = from === null ? ++run.current : run.current;
    setBusy(true);
    setFailed(false);
    try {
      const query = new URLSearchParams({ limit: "25" });
      const stages = FILTERS[filter];
      if (stages.length) query.set("stage", stages.join(","));
      if (from) query.set("cursor", from);
      const page = await extension.api<ListPage>(`/api/orders?${query}`);
      if (run.current !== current) return;
      setOrders((known) => (from === null ? page.data : [...(known ?? []), ...page.data]));
      setCursor(page.nextCursor);
      void readLines(page.data, current);
    } catch {
      if (run.current === current) setFailed(true);
    } finally {
      if (run.current === current) setBusy(false);
    }
  };

  useEffect(() => {
    setOrders(null);
    setLines({});
    void load(null);
  }, [filter]);

  return (
    <div className="mx-auto max-w-[1144px] space-y-4 px-4 pt-5 pb-10 sm:px-8 sm:pt-8" dir={extension.dir} data-extension-order-photos="">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />

      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label={t("filter")} value={filter} onChange={(event) => setFilter(event.target.value as Filter)} wrapperClassName="w-full sm:w-56">
          {(Object.keys(FILTERS) as Filter[]).map((key) => (
            <option key={key} value={key}>
              {t(key)}
            </option>
          ))}
        </Select>
      </div>

      {failed && orders === null ? (
        <Alert tone="critical">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{t("failed")}</span>
            <Button variant="secondary" onClick={() => void load(null)}>
              {t("retry")}
            </Button>
          </div>
        </Alert>
      ) : orders === null ? (
        <div className="space-y-3">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-28 w-full" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <EmptyState icon={<Images aria-hidden="true" />} title={t("empty")} />
      ) : (
        <ul className="space-y-3">
          {orders.map((order) => (
            <li key={order.id}>
              <Card>
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
                  <a href={`/orders/${encodeURIComponent(order.id)}`} className="block min-w-0 lg:w-72 lg:shrink-0" aria-label={`${t("open")} ${order.orderNumber}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground hover:underline" dir="ltr">
                        {order.orderNumber}
                      </span>
                      <Badge tone={TONE[order.stage] ?? "neutral"}>{stageLabels[locale]?.[order.stage] ?? order.stage}</Badge>
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">{when(order.createdAt)}</div>
                    <div className="mt-3 text-sm font-medium text-foreground">{order.customerName}</div>
                    <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground" dir="ltr">
                      <Phone size={12} aria-hidden="true" />
                      {order.phone}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {[order.wilaya, order.commune].filter(Boolean).join(" · ")} · {t(order.deliveryType)}
                    </div>
                    <div className="mt-2 text-sm font-semibold text-foreground">{money(order.codAmount ?? order.price + order.deliveryFee)}</div>
                  </a>
                  <OrderLines state={lines[order.id]} t={t} />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {orders !== null && cursor && (
        <div className="flex justify-center">
          <Button variant="secondary" disabled={busy} onClick={() => void load(cursor)}>
            {t("more")}
          </Button>
        </div>
      )}
      {failed && orders !== null && <Alert tone="critical">{t("failed")}</Alert>}
    </div>
  );
}

function OrderLines({ state, t }: { state: Lines | undefined; t: (key: keyof (typeof messages)["en"]) => string }) {
  if (!state || state.state === "loading") {
    return (
      <div className="flex flex-1 flex-wrap gap-3" aria-label={t("loading_lines")}>
        <Skeleton className="h-24 w-48" />
      </div>
    );
  }
  if (state.state === "failed") return <div className="flex-1 text-sm text-muted-foreground">{t("lines_failed")}</div>;
  return (
    <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
      {state.lines.map((line) => (
        <div key={line.id} className="flex gap-3 rounded-lg border border-border p-2">
          <Photo url={line.image?.url ?? null} alt={line.productName} noPhoto={t("no_photo")} />
          <div className="min-w-0 text-sm">
            <div className="font-medium text-foreground">{line.productName}</div>
            {line.variantLabel && <div className="mt-1 text-foreground">{line.variantLabel}</div>}
            <div className="mt-1 text-xs text-muted-foreground">
              {t("qty")}: {line.quantity}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function Photo({ url, alt, noPhoto }: { url: string | null; alt: string; noPhoto: string }) {
  const [broken, setBroken] = useState(false);
  if (!url || broken) {
    return (
      <span role="img" aria-label={noPhoto} className="flex size-24 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <ImageOff size={20} aria-hidden="true" />
      </span>
    );
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" className="shrink-0">
      <img src={url} alt={alt} loading="lazy" decoding="async" onError={() => setBroken(true)} className="size-24 rounded-md object-cover" />
    </a>
  );
}
