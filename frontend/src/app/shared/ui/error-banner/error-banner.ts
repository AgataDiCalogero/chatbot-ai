import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Banner di errore: `role="alert"` così viene annunciato subito. Dumb. */
@Component({
  selector: 'pc-error-banner',
  template: `<p class="banner" role="alert">{{ message() }}</p>`,
  styleUrl: './error-banner.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ErrorBanner {
  readonly message = input.required<string>();
}
