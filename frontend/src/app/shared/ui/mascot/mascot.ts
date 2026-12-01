import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Broccolino di Planty Chef: SVG inline, sbatte gli occhi e dondola piano. Decorativo. Dumb. */
@Component({
  selector: 'pc-mascot',
  templateUrl: './mascot.html',
  styleUrl: './mascot.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Mascot {
  /** Lato in pixel. */
  readonly size = input(72);
}
