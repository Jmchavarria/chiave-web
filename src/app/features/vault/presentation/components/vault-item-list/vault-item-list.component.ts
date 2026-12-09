import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  heroArchiveBoxSolid,
  heroArrowUturnLeftSolid,
  heroCheckSolid,
  heroClipboardDocumentSolid,
  heroExclamationTriangleSolid,
  heroFolderArrowDownSolid,
  heroFolderSolid,
  heroMagnifyingGlassSolid,
  heroStarSolid,
  heroTrashSolid,
} from '@ng-icons/heroicons/solid';
import { VaultModel } from '../../../domain/models/vault.model';
import { VaultListActionsConfig, VaultEmptyStateConfig } from './types/vault-item-list.types';

@Component({
  selector: 'app-vault-item-list',
  standalone: true,
  imports: [NgIcon, DatePipe],
  providers: [
    provideIcons({
      heroArchiveBoxSolid,
      heroArrowUturnLeftSolid,
      heroCheckSolid,
      heroClipboardDocumentSolid,
      heroExclamationTriangleSolid,
      heroFolderArrowDownSolid,
      heroFolderSolid,
      heroMagnifyingGlassSolid,
      heroStarSolid,
      heroTrashSolid,
    }),
  ],
  templateUrl: './vault-item-list.component.html',
  styleUrl: './vault-item-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VaultItemListComponent {
  readonly items = input<VaultModel[]>([]);
  readonly isLoading = input<boolean>(false);
  readonly error = input<string | null>(null);
  readonly copiedId = input<number | null>(null);
  readonly typeLabels = input<Record<string, string>>({});
  readonly clickableRows = input<boolean>(false);
  readonly actions = input<VaultListActionsConfig>({});
  readonly emptyState = input<VaultEmptyStateConfig>({
    icon: 'heroArchiveBoxSolid',
    title: 'No items found',
    description: 'There are no items to display here right now.',
  });

  readonly retry = output<void>();
  readonly itemClick = output<VaultModel>();
  readonly moveToFolder = output<VaultModel>();
  readonly toggleFavorite = output<VaultModel>();
  readonly copy = output<{ item: VaultModel; event: Event }>();
  readonly archive = output<VaultModel>();
  readonly unarchive = output<{ item: VaultModel; event: Event }>();
  readonly restore = output<VaultModel>();
  readonly moveToTrash = output<VaultModel>();
  readonly deletePermanent = output<VaultModel>();

  initial(item: VaultModel): string {
    return item.title.trim().charAt(0).toUpperCase() || '?';
  }

  getTypeLabel(item: VaultModel): string {
    const labels = this.typeLabels();
    return labels[item.type] ?? item.type;
  }
}
