import { ChangeDetectionStrategy, Component, computed, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  heroChevronDownSolid,
  heroFolderPlusSolid,
  heroFolderSolid,
  heroPlusSolid,
  heroSquares2x2Solid,
} from '@ng-icons/heroicons/solid';

import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { NewItemFormComponent } from '../../../vault/presentation/components/new-item.form.component';
import { VaultItemListComponent } from '../../../vault/presentation/components/vault-item-list/vault-item-list.component';
import { VaultModalService } from '../../../vault/services/vault-modal.service';
import { FindVaultByUserIdUseCase } from '../../../vault/application/use-cases/find-vault-by-user-id/find-vault-by-user-id.use-case';
import { CreateVaultUseCase } from '../../../vault/application/use-cases/create-vault/create-vault.use-case';
import { UpdateVaultUseCase } from '../../../vault/application/use-cases/update-vault/update-vault.use-case';
import { CreateVaultProps } from '../../../vault/domain/repositories/vault.repository';
import { VaultModel } from '../../../vault/domain/models/vault.model';
import { VaultItemTypeEnum } from '../../../vault/domain/enums/vault-item-type.enum';
import { VAULT_TYPE_LABELS } from '../../../vault/constants/vault.constants';
import { PaginatedApiResponse } from '../../../../core/interfaces/api-response.interface';
import { FolderModel } from '../../../folders/domain/models/folder.model';
import { AuthService } from '../../../../shared/services/auth.service';
import { UserModel } from '../../../users/domain/models/user.model';
import { ToastService } from '../../../../shared/services/toast.service';
import { GetAllFoldersByUserUseCase } from '../../../folders/application/get-folder-by-users/get-folders-by-user.use-case';
import {
  VaultListActionsConfig,
  VaultEmptyStateConfig,
} from '../components/vault-item-list/types/vault-item-list.types';
import { MarkVaultAsArchivedUseCase } from '../../application/use-cases/mark-vault-as-archived/mark-vault-as-archived.use-case';
import { SoftDeleteVaultUseCase } from '../../application/use-cases/soft-delete/soft-delete-vault.use-case';
// Ajusta la ruta exacta según la ubicación de tu caso de uso de soft delete:

@Component({
  selector: 'app-vault',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    NgIcon,
    VaultItemListComponent,
    ModalComponent,
    NewItemFormComponent,
  ],
  providers: [
    VaultModalService,
    provideIcons({
      heroChevronDownSolid,
      heroFolderPlusSolid,
      heroFolderSolid,
      heroPlusSolid,
      heroSquares2x2Solid,
    }),
  ],
  templateUrl: './vault.component.html',
  styleUrl: './vault.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VaultComponent implements OnInit {
  readonly user: UserModel | null;

  readonly isLoading = signal<boolean>(false);
  readonly serverError = signal<string | null>(null);
  private errorTimer: ReturnType<typeof setTimeout> | null = null;

  readonly foldersOpen = signal<boolean>(true);
  readonly selectedFolderId = signal<number | null>(null);
  readonly folderFilter = signal<string>('');
  readonly showFolderForm = signal<boolean>(false);
  readonly folderError = signal<string | null>(null);
  readonly moveItem = signal<boolean>(false);
  readonly selectedItem = signal<VaultModel | null>(null);

  readonly copiedId = signal<number | null>(null);
  private copyTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly pendingFavorites = new Set<number>();
  private readonly pendingArchive = new Set<number>();
  private readonly pendingTrash = new Set<number>();
  readonly typeLabels = VAULT_TYPE_LABELS;

  readonly listActions: VaultListActionsConfig = {
    moveToFolder: true,
    favorite: true,
    copy: true,
    archive: true,
    moveToTrash: true,
  };

  readonly folderForm;

  readonly vaultItems = signal<PaginatedApiResponse<VaultModel>>({
    data: [],
    limit: 0,
    page: 0,
    total: 0,
    totalPages: 0,
    success: false,
    message: '',
  });

  readonly folders = signal<PaginatedApiResponse<FolderModel>>({
    data: [],
    limit: 0,
    page: 0,
    total: 0,
    totalPages: 0,
    success: false,
    message: '',
  });

  readonly visibleItems = computed<VaultModel[]>(() => {
    const folderId = this.selectedFolderId();
    const items = this.vaultItems().data;
    if (folderId === null) {
      return items;
    }
    return items.filter(
      (item) => (item as VaultModel & { folderId?: number | null }).folderId === folderId,
    );
  });

  readonly pageTitle = computed<string>(() => {
    const folderId = this.selectedFolderId();
    if (folderId === null) return 'My vault';
    return this.folders().data.find((f) => f.id === folderId)?.name ?? 'My vault';
  });

  readonly statusMessage = computed<string>(() => {
    const count = this.visibleItems().length;
    return `${count} ${count === 1 ? 'item' : 'items'} displayed in ${this.pageTitle()}`;
  });

  readonly emptyState = computed<VaultEmptyStateConfig>(() =>
    this.selectedFolderId() !== null
      ? {
          icon: 'heroFolderSolid',
          title: 'This folder is empty',
          description: 'Use the folder button on any item to move it here.',
        }
      : {
          icon: 'heroMagnifyingGlassSolid',
          title: 'Nothing found',
          description: 'Try another search or add your first item.',
        },
  );

  constructor(
    private readonly fb: FormBuilder,
    private readonly findVaultByUserIdUseCase: FindVaultByUserIdUseCase,
    private readonly createVaultUseCase: CreateVaultUseCase,
    private readonly updateVaultUseCase: UpdateVaultUseCase,
    private readonly markVaultAsArchivedUseCase: MarkVaultAsArchivedUseCase,
    private readonly softDeleteVaultUseCase: SoftDeleteVaultUseCase,
    private readonly getAllFoldersByUserUseCase: GetAllFoldersByUserUseCase,
    private readonly authService: AuthService,
    private readonly toastService: ToastService,
    protected readonly modalState: VaultModalService,
  ) {
    this.user = this.authService.currentUser();
    this.folderForm = this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(50)]],
    });
  }

  ngOnInit(): void {
    this.loadVaultItems();
    this.loadFolders();
  }

  async loadVaultItems(): Promise<void> {
    if (!this.user?.id) return;

    this.isLoading.set(true);
    this.serverError.set(null);

    try {
      const response = await this.findVaultByUserIdUseCase.execute();
      this.vaultItems.set(response);
    } catch (error: any) {
      const message =
        error?.error?.error?.message ?? error?.message ?? 'No se pudieron cargar los elementos.';
      this.setServerError(message);
    } finally {
      this.isLoading.set(false);
    }
  }

  private async loadFolders(): Promise<void> {
    if (!this.user?.id) return;
    try {
      const response = await this.getAllFoldersByUserUseCase.execute();
      this.folders.set(response);
    } catch {
      // manejo silencioso o notificación si aplica
    }
  }

  toggleFolders(): void {
    this.foldersOpen.update((open) => !open);
  }

  selectFolder(folderId: number | null | undefined): void {
    this.selectedFolderId.set(folderId ?? null);
  }

  openFolderForm(): void {
    this.folderError.set(null);
    this.folderForm.reset({ name: '' });
    this.showFolderForm.set(true);
  }

  closeFolderForm(): void {
    this.showFolderForm.set(false);
    this.folderError.set(null);
  }

  async createFolder(): Promise<void> {
    if (this.folderForm.invalid) return;
    const name = this.folderForm.value.name?.trim();
    if (!name) return;

    this.folderError.set(null);
    await this.loadFolders();
    this.closeFolderForm();
  }

  openMove(): void {
    this.moveItem.set(true);
  }

  closeMove(): void {
    this.moveItem.set(false);
    this.selectedItem.set(null);
  }

  async moveTo(folderId: number): Promise<void> {
    const item = this.selectedItem();
    if (!item) return;

    try {
      await this.updateVaultUseCase.execute({
        id: item.id,
        data: { folderId } as Partial<CreateVaultProps>,
      });
      this.toastService?.success?.('Elemento movido a la carpeta');
      this.closeMove();
      await this.loadVaultItems();
    } catch {
      this.toastService?.error?.('No se pudo mover el elemento.');
    }
  }

  openCreate(type: VaultItemTypeEnum = VaultItemTypeEnum.LOGIN): void {
    this.modalState.openCreate(type);
  }

  openEdit(vault: VaultModel): void {
    this.modalState.openEdit(vault);
  }

  saveVault(vault: CreateVaultProps): void {
    switch (this.modalState.mode()) {
      case 'create':
        this.createVault(vault);
        break;
      case 'edit':
        this.updateVault(vault);
        break;
    }
  }

  private createVault(input: CreateVaultProps): void {
    this.isLoading.set(true);
    const payload: CreateVaultProps = this.selectedFolderId()
      ? ({ ...input, folderId: this.selectedFolderId() } as CreateVaultProps)
      : input;

    this.createVaultUseCase
      .execute(payload)
      .then(() => {
        this.modalState.close();
        this.toastService?.success?.('Elemento creado correctamente');
        this.loadVaultItems();
      })
      .catch((error) => {
        console.error('Error al crear vault item:', error);
        const message =
          error?.error?.error?.message ?? error?.message ?? 'No fue posible crear el elemento.';
        this.setServerError(message);
        this.toastService?.error?.(message);
      })
      .finally(() => {
        this.isLoading.set(false);
      });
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
        this.modalState.close();
        this.toastService?.success?.('Elemento actualizado correctamente');
        this.loadVaultItems();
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

  async toggleFavorite(item: VaultModel): Promise<void> {
    if (this.pendingFavorites.has(item.id)) return;
    this.pendingFavorites.add(item.id);

    const currentFavorite = item.isFavorite;
    this.setFavorite(item.id, !currentFavorite);

    try {
      await this.updateVaultUseCase.execute({
        data: { isFavorite: !currentFavorite },
        id: item.id,
      });
    } catch {
      this.setFavorite(item.id, currentFavorite);
      this.toastService?.error?.('No se pudo actualizar favorito.');
    } finally {
      this.pendingFavorites.delete(item.id);
    }
  }

  private setFavorite(id: number, isFavorite: boolean): void {
    this.vaultItems.update((page) => ({
      ...page,
      data: page.data.map((entry: VaultModel) =>
        entry.id === id ? { ...entry, isFavorite } : entry,
      ),
    }));
  }

  async archiveItem(item: VaultModel): Promise<void> {
    if (this.pendingArchive.has(item.id)) return;
    this.pendingArchive.add(item.id);

    const previousState = this.vaultItems();
    this.vaultItems.set({
      ...previousState,
      data: previousState.data.filter((entry) => entry.id !== item.id),
      total: Math.max(0, previousState.total - 1),
    });

    try {
      await this.markVaultAsArchivedUseCase.execute(item.id);
      this.toastService?.success?.('Elemento archivado');
    } catch {
      this.vaultItems.set(previousState);
      this.toastService?.error?.('No se pudo archivar el elemento.');
    } finally {
      this.pendingArchive.delete(item.id);
    }
  }

  async moveToTrash(item: VaultModel): Promise<void> {
    if (this.pendingTrash.has(item.id)) return;
    this.pendingTrash.add(item.id);

    const previousState = this.vaultItems();
    this.vaultItems.set({
      ...previousState,
      data: previousState.data.filter((entry) => entry.id !== item.id),
      total: Math.max(0, previousState.total - 1),
    });

    try {
      await this.softDeleteVaultUseCase.execute(item.id);
      this.toastService?.success?.('Elemento movido a la papelera');
    } catch {
      this.vaultItems.set(previousState);
      this.toastService?.error?.('No se pudo mover el elemento a la papelera.');
    } finally {
      this.pendingTrash.delete(item.id);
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
