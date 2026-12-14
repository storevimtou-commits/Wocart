import { fileURLToPath } from "node:url";
import { Images } from "lucide-react";
import { defineDashboardExtension } from "@wocart/extension/dashboard";
import { passport } from "./passport";

export default defineDashboardExtension({
  passport,
  pages: [{ path: "/ext/order-photos", component: fileURLToPath(new URL("./OrderPhotosScreen.tsx", import.meta.url)), frame: "dashboard", permission: "orders:read" }],
  links: [{ href: "/ext/order-photos", label: { ar: "الطلبيات بالصور", en: "Orders with photos", fr: "Commandes en photos" }, icon: Images, permission: "orders:read" }],
});
