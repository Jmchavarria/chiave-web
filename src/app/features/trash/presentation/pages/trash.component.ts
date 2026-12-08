import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  heroArrowUturnLeftSolid,
  heroCheckSolid,
  heroClipboardDocumentSolid,
  heroTrashSolid,
} from '@ng-icons/heroicons/solid';
import { DatePipe } from '@angular/common';
import { PaginatedApiResponse } from '../../../../core/interfaces/api-response.interface';
import { ToastService } from '../../../../shared/services/toast.service';
import { AuthService } from '../../../../shared/services/auth.service';
import { UserModel } from '../../../users/domain/models/user.model';
import { VAULT_TYPE_LABELS } from '../../../vault/constants/vault.constants';
import { VaultModel } from '../../../vault/domain/models/vault.model';
import { FindTrashVaultUseCase } from '../../../vault/application/use-cases/find-trash-vault/find-trash-vault.use-case';
import { UnarchiveVaultUseCase } from '../../../vault/application/use-cases/unarchive-vault/unarchive-vault.use-case';
import { DeletePermanentVaultUseCase } from '../../../vault/application/use-cases/delete-vault/delete-permanent-vault.use.case';
// Ajusta estas rutas y nombres según tus casos de uso de papelera:
@Component({
  selector: 'app-trash',
  standalone: true,
  imports: [NgIcon, DatePipe],
  providers: [
    provideIcons({
      heroArrowUturnLeftSolid,
      heroCheckSolid,
      heroClipboardDocumentSolid,
      heroTrashSolid,
    }),
  ],
  templateUrl: './trash.component.html',
  styleUrl: './trash.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrashComponent implements OnInit {
  readonly user: UserModel | null;
  serverError = signal<string | null>(null);
  private errorTimer: ReturnType<typeof setTimeout> | null = null;
  isLoading = signal<boolean>(false);
  readonly copiedId = signal<number | null>(null);
  private readonly pendingIds = new Set<number>();
  readonly typeLabels = VAULT_TYPE_LABELS;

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
      // Ajusta el argumento de execute(...) según la firma de tu caso de uso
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

  async copy(item: VaultModel): Promise<void> {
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
