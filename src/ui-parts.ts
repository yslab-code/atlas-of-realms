import type { Resource } from './rules.js';
export const esc = (v: unknown) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  );
export const button = (label: string, id: string, cls = '') =>
  `<button type="button" data-do="${esc(id)}" data-testid="${esc(id)}" class="${cls}">${esc(label)}</button>`;
export const opts = (
  pairs: (readonly [number | string, string])[],
  value?: number | string,
) =>
  pairs
    .map(
      ([k, n]) =>
        `<option value="${esc(k)}"${String(k) === String(value) ? ' selected' : ''}>${esc(n)}</option>`,
    )
    .join('');
export const names: Record<Resource, string> = {
  gold: '金钱',
  grain: '粮食',
  goods: '物资',
  research: '研究点',
};
export const stat = (k: string, v: unknown) =>
  `<div class="stat"><small>${esc(k)}</small><b>${esc(v)}</b></div>`;
