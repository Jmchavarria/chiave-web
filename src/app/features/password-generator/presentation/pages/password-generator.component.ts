import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  heroArrowPathSolid,
  heroCheckSolid,
  heroClipboardDocumentSolid,
} from '@ng-icons/heroicons/solid';
import {
  PasswordGeneratorService,
  PasswordOptions,
} from '../../../../shared/services/password-generator.service';

@Component({
  selector: 'app-password-generator',
  standalone: true,
  imports: [NgIcon],
  providers: [
    provideIcons({
      heroArrowPathSolid,
      heroCheckSolid,
      heroClipboardDocumentSolid,
    }),
  ],
  templateUrl: './password-generator.component.html',
  styleUrl: './password-generator.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PasswordGeneratorComponent {
  constructor(private readonly generatorService: PasswordGeneratorService) {}

  readonly length = signal<number>(16);
  readonly numbers = signal<boolean>(true);
  readonly symbols = signal<boolean>(true);
  readonly copied = signal<boolean>(false);
  private readonly refreshTick = signal<number>(0);
  private copyTimer: ReturnType<typeof setTimeout> | null = null;

  readonly options = computed<PasswordOptions>(() => ({
    length: this.length(),
    numbers: this.numbers(),
    symbols: this.symbols(),
  }));

  readonly password = computed<string>(() => {
    this.refreshTick();
    return this.generatorService.generate(this.options());
  });

  readonly strengthScore = computed<number>(() => this.generatorService.strength(this.options()));

  readonly strengthLabel = computed<string>(() => {
    const score = this.strengthScore();
    if (score <= 2) return 'Weak';
    if (score <= 3) return 'Fair';
    if (score === 4) return 'Strong';
    return 'Very strong';
  });

  readonly strengthBars = [1, 2, 3, 4, 5];

  regenerate(): void {
    this.refreshTick.update((tick) => tick + 1);
  }

  onLengthInput(event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    if (!Number.isNaN(value)) {
      this.length.set(Math.min(Math.max(value, 8), 64));
    }
  }

  toggleNumbers(): void {
    this.numbers.update((v) => !v);
  }

  toggleSymbols(): void {
    this.symbols.update((v) => !v);
  }

  async copy(): Promise<void> {
    const current = this.password();
    if (!current) return;

    try {
      await navigator.clipboard.writeText(current);
      this.copied.set(true);

      if (this.copyTimer) {
        clearTimeout(this.copyTimer);
      }

      this.copyTimer = setTimeout(() => {
        this.copied.set(false);
      }, 1500);
    } catch {
      // Portapapeles bloqueado
    }
  }
}
