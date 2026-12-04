/** Image value stored by Keystatic: an existing URL, optionally overridden by an uploaded file. */
export type Img = { src: string; alt?: string; upload?: string | null };
export const imgSrc = (i?: Partial<Img> | null) => (i?.upload || i?.src || '');
