import { Component, input } from '@angular/core';

@Component({
  selector: 'app-brand',
  template: `
    <span class="brand">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <rect x="2" y="2" width="12" height="12" rx="3" fill="#c4844a" />
        <rect x="18" y="2" width="12" height="12" rx="3" fill="#6f4334" />
        <rect x="2" y="18" width="12" height="12" rx="3" fill="#8d6a4a" />
        <rect x="18" y="18" width="12" height="12" rx="3" fill="#f0d7be" />
      </svg>
      @if (showName()) {
        <span class="brand-copy">
          <strong>Hendrix</strong>
          <small>POS</small>
        </span>
      }
    </span>
  `,
})
export class BrandMark {
  readonly showName = input(true);
}
