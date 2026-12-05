import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sectors, rewriteCartButtons, legacyCheckout } from '../src/lib/checkout.ts';

// The repo is public: the package data must never carry costs, margins, partner rates or contacts.
test('package data has public fields only', () => {
  const raw = readFileSync(new URL('../src/data/kdw-packages.json', import.meta.url), 'utf8');
  const keys = [...raw.matchAll(/"([A-Za-z_]+)"\s*:/g)].map(m => m[1].toLowerCase());
  for (const k of keys) assert.doesNotMatch(k, /cost|margin|partner|rate|contact|email|profit/, `forbidden key: ${k}`);
});

test('every sector package has a price and a Stripe Payment Link', () => {
  assert.ok(sectors.length > 0);
  for (const s of sectors) for (const p of s.packages) {
    assert.ok(p.price > 0, p.id);
    assert.match(p.checkoutUrl, /^https:\/\/buy\.stripe\.com\/\w+$/, p.id);
    assert.ok(p.outlets.length > 0, p.id);
  }
});

test('old WooCommerce buttons become Stripe links without Woo ajax hooks', () => {
  const html = '<a href="/wire/pricing/?utm_source=cp&amp;add-to-cart=9169" data-quantity="1" class="button product_type_simple add_to_cart_button ajax_add_to_cart elementor-button" data-product_id="9169">Get Started</a>';
  const out = rewriteCartButtons(html);
  assert.ok(out.includes(`href="${legacyCheckout(9169)}"`));
  assert.doesNotMatch(out, /ajax_add_to_cart|data-product_id|add-to-cart=/);
  assert.equal(rewriteCartButtons('<a href="/x/">x</a>'), '<a href="/x/">x</a>');
});
