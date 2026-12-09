import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';

import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { NewItemFormComponent } from '../../../vault/presentation/components/new-item.form.component';
import { VaultItemListComponent } from '../../../vault/presentation/components/vault-item-list/vault-item-list.component';

import { VaultModalService } from '../../../vault/services/vault-modal.service';
import { FindVaultArchivedUseCase } from '../../../vault/application/use-cases/find-vault-archived/find-archived.use-case';
import { UpdateVaultUseCase } from '../../../vault/application/use-cases/update-vault/update-vault.use-case';
import { UnarchiveVaultUseCase } from '../../../vault/application/use-cases/unarchive-vault/unarchive-vault.use-case';
import { CreateVaultProps } from '../../../vault/domain/repositories/vault.repository';
import { VaultModel } from '../../../vault/domain/models/vault.model';
import { VAULT_TYPE_LABELS } from '../../../vault/constants/vault.constants';
import { PaginatedApiResponse } from '../../../../core/interfaces/api-response.interface';
import { AuthService } from '../../../../shared/services/auth.service';
import { UserModel } from '../../../users/domain/models/user.model';
import { ToastService } from '../../../../shared/services/toast.service';
import {
  VaultListActionsConfig,
  VaultEmptyStateConfig,
} from '../../../vault/presentation/components/vault-item-list/types/vault-item-list.types';

@Component({
  selector: 'app-archived',
  standalone: true,
  imports: [VaultItemListComponent, ModalComponent, NewItemFormComponent],
  providers: [VaultModalService],
  templateUrl: './archived.component.html',
  styleUrl: './archived.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArchivedComponent implements OnInit {
  readonly user: UserModel | null;
  readonly serverError = signal<string | null>(null);
  private errorTimer: ReturnType<typeof setTimeout> | null = null;
  readonly isLoading = signal<boolean>(false);
  readonly copiedId = signal<number | null>(null);
  private copyTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly pendingUnarchive = new Set<number>();
  readonly typeLabels = VAULT_TYPE_LABELS;

  readonly listActions: VaultListActionsConfig = {
    copy: true,
    unarchive: true,
  };

  readonly emptyState: VaultEmptyStateConfig = {
    icon: 'heroArchiveBoxSolid',
    title: 'No archived items yet',
    description: 'Items you archive from your vault will appear here.',
  };

  readonly archivedItems = signal<PaginatedApiResponse<VaultModel>>({
    data: [],
    limit: 0,
    page: 0,
    total: 0,
    totalPages: 0,
    success: false,
    message: '',
  });

  constructor(
    private readonly findVaultArchivedUseCase: FindVaultArchivedUseCase,
    private readonly updateVaultUseCase: UpdateVaultUseCase,
    private readonly unarchiveVaultUseCase: UnarchiveVaultUseCase,
    private readonly authService: AuthService,
    private readonly toastService: ToastService,
    protected readonly modalState: VaultModalService,
  ) {
    this.user = this.authService.currentUser();
  }

  ngOnInit(): void {
    this.loadArchived();
  }

  async loadArchived(): Promise<void> {
    if (!this.user?.id) return;

    this.isLoading.set(true);
    this.serverError.set(null);

    try {
      const response = await this.findVaultArchivedUseCase.execute();
      this.archivedItems.set(response);
    } catch (error: any) {
      console.error('Error al cargar elementos archivados:', error);
      const message =
        error?.error?.error?.message ??
        error?.message ??
        'No se pudieron cargar los elementos archivados.';
      this.setServerError(message);
      this.toastService?.error?.(message);
    } finally {
      this.isLoading.set(false);
    }
  }

  openEdit(vault: VaultModel): void {
    this.modalState.openEdit(vault);
  }

  saveVault(vault: CreateVaultProps): void {
    if (this.modalState.mode() === 'edit') {
      this.updateVault(vault);
    }
  }

  private updateVault(input: CreateVaultProps): void {
    const vault = this.modalState.selectedVault();
    if (!vault) return;

    this.isLoading.set(true);

    this.updateVaultUseCase
      .execute({
        data: input,
        id: vault.id,
      })
      .then(() => {
        this.toastService?.success?.('Elemento actualizado correctamente');
        this.modalState.close();
        this.loadArchived();
      })
      .catch((error) => {
        console.error('Error al actualizar vault item:', error);
        const message =
          error?.error?.error?.message ?? error?.message ?? 'No se pudo actualizar el elemento.';
        this.setServerError(message);
        this.toastService?.error?.(message);
      })
      .finally(() => {
        this.isLoading.set(false);
      });
  }

  async unarchive(item: VaultModel, event?: Event): Promise<void> {
    event?.stopPropagation();
    if (this.pendingUnarchive.has(item.id)) return;
    this.pendingUnarchive.add(item.id);

    const previousState = this.archivedItems();

    this.archivedItems.set({
      ...previousState,
      data: previousState.data.filter((entry) => entry.id !== item.id),
      total: Math.max(0, previousState.total - 1),
    });

    try {
      await this.unarchiveVaultUseCase.execute(item.id);
      this.toastService?.success?.('Elemento desarchivado correctamente');
    } catch (error) {
      console.error('Error al desarchivar elemento:', error);
      this.archivedItems.set(previousState);
      this.toastService?.error?.('No se pudo desarchivar el elemento.');
    } finally {
      this.pendingUnarchive.delete(item.id);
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

  private setServerError(message: string): void {
    this.serverError.set(message);

    if (this.errorTimer) {
      clearTimeout(this.errorTimer);
    }

    this.errorTimer = setTimeout(() => {
      this.serverError.set(null);
    }, 5000);
  }
}
