import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { UI_TEXT } from './core/i18n/ui-text';
import { ThemeService } from './core/theme/theme.service';
import { ChatPage } from './features/chat/chat-page';
import { ChatStore } from './features/chat/chat.store';
import { ThemeMenu } from './shared/ui/theme-menu/theme-menu';

/** Shell dell'applicazione: header con le azioni globali, area principale e footer. */
@Component({
  selector: 'pc-root',
  imports: [ThemeMenu, ChatPage],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly text = UI_TEXT;
  protected readonly theme = inject(ThemeService);
  protected readonly chat = inject(ChatStore);
}
