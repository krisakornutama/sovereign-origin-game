// src/ui/about.js — About / Data & Privacy / License modal body (built from i18n keys).
// Links open the public source repository and license; the game itself never fetches them.

import { t } from '../i18n.js';
import { esc } from './dom.js';
import { SOURCE_URL, LICENSE_URL, UPSTREAM_URL, PRIVACY_URL } from '../version.js';

export function aboutHtml({ version = '', platform = 'web' } = {}) {
  const link = (href, label) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
  return `
    <div class="about">
      <div class="about-meta">
        <span>${t('about.version')} <b>${esc(version)}</b></span>
        <span>${t('about.platform')} <b>${esc(platform || 'web')}</b></span>
      </div>
      <section class="about-sec">
        <h3>${t('about.game.h')}</h3>
        <p>${esc(t('about.game.p'))}</p>
        <p>${esc(t('about.controls.p'))}</p>
      </section>
      <section class="about-sec">
        <h3>${t('about.prologue.h')}</h3>
        <p>${esc(t('about.prologue.p'))}</p>
        <p><button type="button" class="btn btn-ghost btn-sm" data-action="open-prologue">${esc(t('about.prologue.btn'))}</button></p>
      </section>
      <section class="about-sec">
        <h3>${t('about.privacy.h')}</h3>
        <p>${esc(t('about.privacy.p'))}</p>
        <p class="about-links">${link(PRIVACY_URL, t('about.privacy.link'))}</p>
      </section>
      <section class="about-sec">
        <h3>${t('about.license.h')}</h3>
        <p>${esc(t('about.license.p'))}</p>
        <p class="about-links">
          ${link(SOURCE_URL, t('about.license.source'))}
          ${link(LICENSE_URL, t('about.license.agpl'))}
          ${link(UPSTREAM_URL, t('about.license.upstream'))}
        </p>
      </section>
    </div>`;
}
