import { defineExtension } from "@wocart/extension";

export const passport = defineExtension({
  key: "order-photos",
  name: "Order photos",
  version: "0.1.0",
  publisher: "Velora Élégance",
  platform: ">=10.7.0 <11.0.0",
  permissions: {},
  about: {
    ar: "قائمة الطلبيات مع صورة كل منتج ولونه ومقاسه",
    en: "The orders list with each product's photo, colour and size",
    fr: "La liste des commandes avec la photo, la couleur et la taille de chaque produit",
  },
});
