import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { PaginatedApiResponse } from '../../../../core/interfaces/api-response.interface';
import { ToastService } from '../../../../shared/services/toast.service';
import { AuthService } from '../../../../shared/services/auth.service';
import { UserModel } from '../../../users/domain/models/user.model';
import { VAULT_TYPE_LABELS } from '../../../vault/constants/vault.constants';
import { VaultModel } from '../../../vault/domain/models/vault.model';
import { FindTrashVaultUseCase } from '../../../vault/application/use-cases/find-trash-vault/find-trash-vault.use-case';
import { UnarchiveVaultUseCase } from '../../../vault/application/use-cases/unarchive-vault/unarchive-vault.use-case';
import { VaultItemListComponent } from '../../../vault/presentation/components/vault-item-list/vault-item-list.component';

import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import {
  VaultEmptyStateConfig,
  VaultListActionsConfig,
} from '../../../vault/presentation/components/vault-item-list/types/vault-item-list.types';
import { DeletePermanentVaultUseCase } from '../../../vault/application/use-cases/delete-vault/delete-permanent-vault.use.case';

@Component({
  selector: 'app-trash',
  standalone: true,
  imports: [VaultItemListComponent, ModalComponent],
  templateUrl: './trash.component.html',
  styleUrl: './trash.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrashComponent implements OnInit {
  readonly user: UserModel | null;
  readonly serverError = signal<string | null>(null);
  private errorTimer: ReturnType<typeof setTimeout> | null = null;
  readonly isLoading = signal<boolean>(false);
  readonly copiedId = signal<number | null>(null);
  private copyTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly pendingIds = new Set<number>();
  readonly typeLabels = VAULT_TYPE_LABELS;
  readonly itemToDelete = signal<VaultModel | null>(null);

  readonly listActions: VaultListActionsConfig = {
    copy: true,
    restore: true,
    deletePermanent: true,
  };

  readonly emptyState: VaultEmptyStateConfig = {
    icon: 'heroTrashSolid',
    title: 'Trash is empty',
    description: 'Deleted items will stay here until restored or removed permanently.',
  };

  readonly trashItems = signal<PaginatedApiResponse<VaultModel>>({
    data: [],
    limit: 0,
    page: 0,
    total: 0,
    totalPages: 0,
    success: false,
    message: '',
  });

  constructor(
    private readonly findTrashVaultUseCase: FindTrashVaultUseCase,
    private readonly unarchiveVaultUseCase: UnarchiveVaultUseCase,
    private readonly deletePermanentVaultUseCase: DeletePermanentVaultUseCase,
    private readonly authService: AuthService,
    private readonly toastService: ToastService,
  ) {
    this.user = this.authService.currentUser();
  }

  ngOnInit(): void {
    this.loadTrash();
  }

  async loadTrash(): Promise<void> {
    if (!this.user?.id) return;

    this.isLoading.set(true);
    this.serverError.set(null);

    try {
      const response = await this.findTrashVaultUseCase.execute();
      this.trashItems.set(response);
    } catch (error: any) {
      console.error('Error al cargar la papelera:', error);
      const message =
        error?.error?.error?.message ??
        error?.message ??
        'No se pudieron cargar los elementos de la papelera.';
      this.showServerError(message);
      this.toastService.error(message);
    } finally {
      this.isLoading.set(false);
    }
  }

  async restoreItem(item: VaultModel): Promise<void> {
    if (this.pendingIds.has(item.id)) return;
    this.pendingIds.add(item.id);

    const previousState = this.trashItems();

    this.trashItems.set({
      ...previousState,
      data: previousState.data.filter((entry) => entry.id !== item.id),
      total: Math.max(0, previousState.total - 1),
    });

    try {
      await this.unarchiveVaultUseCase.execute(item.id);
      this.toastService.success('Elemento restaurado correctamente');
    } catch (error) {
      console.error('Error al restaurar elemento:', error);
      this.trashItems.set(previousState);
      this.toastService.error('No se pudo restaurar el elemento');
    } finally {
      this.pendingIds.delete(item.id);
    }
  }

  requestDeletePermanent(item: VaultModel): void {
    console.log('si está funcionando');
    if (this.pendingIds.has(item.id)) return;
    this.itemToDelete.set(item);
  }

  cancelDeletePermanent(): void {
    this.itemToDelete.set(null);
  }

  async confirmDeletePermanent(): Promise<void> {
    const item = this.itemToDelete();
    if (!item) return;

    this.itemToDelete.set(null);
    await this.deletePermanently(item);
  }

  async deletePermanently(item: VaultModel): Promise<void> {
    if (this.pendingIds.has(item.id)) return;
    this.pendingIds.add(item.id);

    const previousState = this.trashItems();

    this.trashItems.set({
      ...previousState,
      data: previousState.data.filter((entry) => entry.id !== item.id),
      total: Math.max(0, previousState.total - 1),
    });

    try {
      await this.deletePermanentVaultUseCase.execute(item.id);
      this.toastService.success('Elemento eliminado permanentemente');
    } catch (error) {
      console.error('Error al eliminar elemento:', error);
      this.trashItems.set(previousState);
      this.toastService.error('No se pudo eliminar el elemento');
    } finally {
      this.pendingIds.delete(item.id);
    }
  }

  async copy(item: VaultModel, event?: Event): Promise<void> {
    event?.stopPropagation();
    try {
      await navigator.clipboard.writeText(item.title);
      this.copiedId.set(item.id);
      if (this.copyTimer) clearTimeout(this.copyTimer);
      this.copyTimer = setTimeout(() => this.copiedId.set(null), 1500);
    } catch {
      // portapapeles bloqueado
    }
  }

  private showServerError(message: string): void {
    this.serverError.set(message);

    if (this.errorTimer) {
      clearTimeout(this.errorTimer);
    }

    this.errorTimer = setTimeout(() => {
      this.serverError.set(null);
    }, 5000);
  }
}
