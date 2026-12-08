import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  heroArrowPathSolid,
  heroBoltSolid,
  heroExclamationTriangleSolid,
  heroShieldCheckSolid,
} from '@ng-icons/heroicons/solid';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { AuthService } from '../../../../shared/services/auth.service';
import { SecurityCheckService } from '../../../../shared/services/security-check.service';
import { UserModel } from '../../../users/domain/models/user.model';
import { FindVaultByUserIdUseCase } from '../../../vault/application/use-cases/find-vault-by-user-id/find-vault-by-user-id.use-case';
import { UpdateVaultUseCase } from '../../../vault/application/use-cases/update-vault/update-vault.use-case';
import { VAULT_TYPE_LABELS } from '../../../vault/constants/vault.constants';
import { VaultModel } from '../../../vault/domain/models/vault.model';
import { CreateVaultProps } from '../../../vault/domain/repositories/vault.repository';
import { NewItemFormComponent } from '../../../vault/presentation/components/new-item.form.component';
import { VaultModalService } from '../../../vault/services/vault-modal.service';

@Component({
  selector: 'app-security-check',
  standalone: true,
  imports: [DatePipe, RouterLink, NgIcon, ModalComponent, NewItemFormComponent],
  providers: [
    VaultModalService,
    provideIcons({
      heroArrowPathSolid,
      heroBoltSolid,
      heroExclamationTriangleSolid,
      heroShieldCheckSolid,
    }),
  ],
  templateUrl: './security-check.component.html',
  styleUrl: './security-check.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SecurityCheckComponent implements OnInit {
  readonly user: UserModel | null;
  readonly items = signal<VaultModel[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly serverError = signal<string | null>(null);
  readonly typeLabels = VAULT_TYPE_LABELS;

  readonly report = computed(() => this.auditService.analyze(this.items()));

  readonly scoreStatus = computed<'good' | 'warn' | 'bad'>(() => {
    const score = this.report().score;
    if (score >= 80) return 'good';
    if (score >= 50) return 'warn';
    return 'bad';
  });

  constructor(
    private readonly findVaultByUserIdUseCase: FindVaultByUserIdUseCase,
    private readonly updateVaultUseCase: UpdateVaultUseCase,
    private readonly authService: AuthService,
    private readonly auditService: SecurityCheckService,
    protected readonly modalState: VaultModalService,
  ) {
    this.user = this.authService.currentUser();
  }

  ngOnInit(): void {
    this.loadItems();
  }

  loadItems(): void {
    if (!this.user?.id) return;

    this.isLoading.set(true);
    this.serverError.set(null);

    this.findVaultByUserIdUseCase
      .execute()
      .then((response) => {
        this.items.set(response.data ?? []);
      })
      .catch((err) => {
        this.serverError.set(err?.error?.message ?? 'Could not run security check.');
      })
      .finally(() => {
        this.isLoading.set(false);
      });
  }

  openEdit(item: VaultModel): void {
    this.modalState.openEdit(item);
  }

  saveVault(input: CreateVaultProps): void {
    const selected = this.modalState.selectedVault();
    if (!selected || this.modalState.mode() !== 'edit') return;

    this.isLoading.set(true);
    this.updateVaultUseCase
      .execute({ id: selected.id, data: input })
      .then(() => {
        this.modalState.close();
        this.loadItems();
      })
      .finally(() => {
        this.isLoading.set(false);
      });
  }

  initial(item: VaultModel): string {
    return item.title.trim().charAt(0).toUpperCase() || '?';
  }
}
