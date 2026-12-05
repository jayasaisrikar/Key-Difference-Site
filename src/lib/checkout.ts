// KD Wire checkout: package data and Stripe Payment Links. WooCommerce is gone (PRD, 1 Dec 2026).
// Data: src/data/kdw-packages.json, generated from the KD Wire packages sheet (public fields only: never costs or partner rates).
import data from '../data/kdw-packages.json' with { type: 'json' };

export type Outlet = { name: string; url: string; dr?: number; traffic?: number; note?: string };
export type Package = { id: string; name: string; tier: string; price: number; checkoutUrl: string; outlets: Outlet[]; includes: string[] };
export type Sector = { slug: string; label: string; title: string; intro: string; packages: Package[] };

export const sectors = data.sectors as Sector[];
export const sector = (slug: string) => sectors.find(s => s.slug === slug);

/** Stripe Payment Link for an old WooCommerce product id (the existing /wire/pricing/ packages). */
export function legacyCheckout(productId: string | number): string | undefined {
  return (data.legacy as Record<string, string>)[`woo-${productId}`];
}

/** Old WooCommerce "Get Started" buttons → Stripe Payment Links (and drop Woo's ajax hooks so the link just opens). */
export function rewriteCartButtons(html: string): string {
  if (!html.includes('add-to-cart=')) return html;
  return html.replace(/<a\b[^>]*>/gi, tag => {
    const id = tag.match(/add-to-cart=(\d+)/)?.[1];
    const url = id && legacyCheckout(id);
    if (!url) return tag;
    return tag
      .replace(/\shref="[^"]*"/i, ` href="${url}"`)
      .replace(/\s(?:data-product_id|data-product_sku|data-quantity|aria-describedby)="[^"]*"/gi, '')
      .replace(/\b(?:ajax_add_to_cart|add_to_cart_button|product_type_simple)\b/g, '');
  });
}

export const money = (n: number) => '$' + n.toLocaleString('en-US');
export const visits = (n?: number) => n == null ? '' : n < 1000 ? '<1k' : n >= 1_000_000 ? `${(n / 1e6).toFixed(1)}M` : `${Math.round(n / 1000)}k`;
