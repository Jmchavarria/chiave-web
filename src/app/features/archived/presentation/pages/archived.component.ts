import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  heroArchiveBoxSolid,
  heroArrowUturnLeftSolid,
  heroCheckSolid,
  heroClipboardDocumentSolid,
} from '@ng-icons/heroicons/solid';

import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { NewItemFormComponent } from '../../../vault/presentation/components/new-item.form.component';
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

@Component({
  selector: 'app-archived',
  standalone: true,
  imports: [NgIcon, DatePipe, ModalComponent, NewItemFormComponent],
  providers: [
    VaultModalService,
    provideIcons({
      heroArchiveBoxSolid,
      heroArrowUturnLeftSolid,
      heroCheckSolid,
      heroClipboardDocumentSolid,
    }),
  ],
  templateUrl: './archived.component.html',
  styleUrl: './archived.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArchivedComponent implements OnInit {
  readonly user: UserModel | null;
  serverError = signal<string | null>(null);
  private errorTimer: ReturnType<typeof setTimeout> | null = null;
  isLoading = signal<boolean>(false);
  readonly copiedId = signal<number | null>(null);
  private readonly pendingRestore = new Set<number>();
  readonly typeLabels = VAULT_TYPE_LABELS;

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
    protected readonly modalState: VaultModalService,
    private readonly toastService: ToastService,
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
      this.showServerError(message);
      this.toastService.error(message);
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
        this.toastService.success('Elemento actualizado correctamente');
        this.modalState.close();
        this.loadArchived();
      })
      .catch((error) => {
        console.error('Error al actualizar vault item:', error);
        const message =
          error?.error?.error?.message ?? error?.message ?? 'No se pudo actualizar el elemento.';
        this.showServerError(message);
        this.toastService.error(message);
      })
      .finally(() => {
        this.isLoading.set(false);
      });
  }

  async unarchive(item: VaultModel, event?: Event): Promise<void> {
    event?.stopPropagation();
    if (this.pendingRestore.has(item.id)) return;
    this.pendingRestore.add(item.id);

    const previousState = this.archivedItems();

    this.archivedItems.set({
      ...previousState,
      data: previousState.data.filter((entry) => entry.id !== item.id),
      total: Math.max(0, previousState.total - 1),
    });

    try {
      await this.unarchiveVaultUseCase.execute(item.id);
      this.toastService.success('Elemento desarchivado correctamente');
    } catch (error) {
      console.error('Error al desarchivar elemento:', error);
      this.archivedItems.set(previousState);
      this.toastService.error('No se pudo desarchivar el elemento.');
    } finally {
      this.pendingRestore.delete(item.id);
    }
  }

  async copy(item: VaultModel, event?: Event): Promise<void> {
    event?.stopPropagation();
    try {
      await navigator.clipboard.writeText(item.title);
      this.copiedId.set(item.id);
      setTimeout(() => this.copiedId.set(null), 1500);
    } catch {
      // portapapeles bloqueado
    }
  }

  initial(item: VaultModel): string {
    return item.title.charAt(0).toUpperCase();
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
