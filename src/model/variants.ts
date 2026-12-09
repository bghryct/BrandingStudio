/**
 * Product names with their own descriptor. A line of the brand's product names can say what that
 * one product is after a dash: "Pils — Czech-style lager · 4.8% abv". Unset, every product shares
 * the brand's descriptor, so a brewery's porter was labelled an IPA.
 */
import type { BrandCopy } from './types';

const SPLIT = /^(.*?\S)\s+[—–|]\s+(\S.*)$/;

/** A product-name line as its name and its own descriptor ('' when it has none). */
export function splitVariant(line: string): { name: string; descriptor: string } {
  const m = SPLIT.exec(line.trim());
  return m ? { name: m[1].trim(), descriptor: m[2].trim() } : { name: line.trim(), descriptor: '' };
}

/** The copy with its names split from their own descriptors (variantDescriptors), if any have one. */
export function splitNames(copy: BrandCopy): BrandCopy {
  if (copy.variantDescriptors || !copy.variants.some((v) => SPLIT.test(v.trim()))) return copy;
  const parts = copy.variants.map(splitVariant);
  return { ...copy, variants: parts.map((p) => p.name), variantDescriptors: parts.map((p) => p.descriptor) };
}

/**
 * Copy for one product of the range: the names without their descriptors, and the descriptor that
 * product's own line gives, if any. `variant` indexes the names as the designers do.
 */
export function copyForVariant(copy: BrandCopy, variant: number): BrandCopy {
  // Copy straight from a starter brand still has them on the lines.
  const split = splitNames(copy);
  const names = split.variants, descs = split.variantDescriptors;
  if (!descs || !names.length) return copy;
  const own = descs[((variant % names.length) + names.length) % names.length] ?? '';
  return { ...split, descriptor: own || copy.descriptor };
}
