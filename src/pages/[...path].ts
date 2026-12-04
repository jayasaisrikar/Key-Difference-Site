import type { APIRoute } from 'astro';
import { serveSite } from '../lib/site.ts';

export const prerender = false;
export const GET: APIRoute = ({ request }) => serveSite(request);
