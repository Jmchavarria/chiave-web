import { Injectable } from '@angular/core';
import { VaultRepository } from '../../../domain/repositories/vault.repository';
import { PaginatedApiResponse } from '../../../../../core/interfaces/api-response.interface';
import { VaultModel } from '../../../domain/models/vault.model';

@Injectable({
  providedIn: 'root',
})
export class FindTrashVaultUseCase {
  constructor(private readonly repository: VaultRepository) {}

  execute(): Promise<PaginatedApiResponse<VaultModel>> {
    return this.repository.findTrash();
  }
}
