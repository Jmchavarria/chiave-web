import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  heroCheckSolid,
  heroClipboardDocumentSolid,
  heroStarSolid,
} from '@ng-icons/heroicons/solid';

import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { NewItemFormComponent } from '../../../vault/presentation/components/new-item.form.component';
import { VaultModalService } from '../../../vault/services/vault-modal.service';
import { FindVaultByUserIdUseCase } from '../../../vault/application/use-cases/find-vault-by-user-id/find-vault-by-user-id.use-case';
import { UpdateVaultUseCase } from '../../../vault/application/use-cases/update-vault/update-vault.use-case';
import { CreateVaultProps } from '../../../vault/domain/repositories/vault.repository';
import { VaultModel } from '../../../vault/domain/models/vault.model';
import { VAULT_TYPE_LABELS } from '../../../vault/constants/vault.constants';
import { PaginatedApiResponse } from '../../../../core/interfaces/api-response.interface';
import { IQueryParams } from '../../../../core/interfaces/query-params.interface';
import { AuthService } from '../../../../shared/services/auth.service';
import { UserModel } from '../../../users/domain/models/user.model';
import { ToastService } from '../../../../shared/services/toast.service';

@Component({
  selector: 'app-favorites',
  standalone: true,
  imports: [NgIcon, DatePipe, ModalComponent, NewItemFormComponent],
  providers: [
    VaultModalService,
    provideIcons({
      heroCheckSolid,
      heroClipboardDocumentSolid,
      heroStarSolid,
    }),
  ],
  templateUrl: './favorites.component.html',
  styleUrl: './favorites.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FavoritesComponent implements OnInit {
  private readonly findVaultByUserIdUseCase = inject(FindVaultByUserIdUseCase);
  private readonly updateVaultUseCase = inject(UpdateVaultUseCase);
  private readonly authService = inject(AuthService);
  private readonly toastService = inject(ToastService);
  protected readonly modalState = inject(VaultModalService);

  readonly user: UserModel | null = this.authService.currentUser();

  serverError = signal<string | null>(null);
  private errorTimer: ReturnType<typeof setTimeout> | null = null;
  isLoading = signal<boolean>(false);
  readonly copiedId = signal<number | null>(null);
  private readonly pendingFavorites = new Set<number>();
  readonly typeLabels = VAULT_TYPE_LABELS;

  readonly favorites = signal<PaginatedApiResponse<VaultModel>>({
    data: [],
    limit: 0,
    page: 0,
    total: 0,
    totalPages: 0,
    success: false,
    message: '',
  });

  ngOnInit(): void {
    this.loadFavorites();
  }

  loadFavorites(): void {
    if (!this.user?.id) return;

    this.isLoading.set(true);
    this.serverError.set(null);

    const filters: IQueryParams[] = [{ name: 'isFavorite', value: true }];

    this.findVaultByUserIdUseCase
      .execute({ filter: filters })
      .then((response: PaginatedApiResponse<VaultModel>) => {
        this.favorites.set(response);
      })
      .catch((err) => {
        const message = err?.error?.message ?? 'No se pudieron cargar los favoritos.';
        this.setServerError(message);
        this.toastService?.error?.(message);
      })
      .finally(() => {
        this.isLoading.set(false);
      });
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
        this.modalState.close();
        this.loadFavorites();
      })
      .catch((error) => {
        console.error('Error al actualizar vault item:', error);
        const message = error?.error?.message ?? 'No se pudo actualizar el elemento.';
        this.toastService?.error?.(message);
      })
      .finally(() => {
        this.isLoading.set(false);
      });
  }

  async toggleFavorite(item: VaultModel): Promise<void> {
    if (this.pendingFavorites.has(item.id)) return;
    this.pendingFavorites.add(item.id);

    const previousState = this.favorites();
    const nextFavorite = !item.isFavorite;

    this.favorites.set({
      ...previousState,
      data: previousState.data.filter((fav) => fav.id !== item.id),
      total: Math.max(0, previousState.total - 1),
    });

    try {
      await this.updateVaultUseCase.execute({
        id: item.id,
        data: { isFavorite: nextFavorite },
      });
    } catch {
      this.favorites.set(previousState);
    } finally {
      this.pendingFavorites.delete(item.id);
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
