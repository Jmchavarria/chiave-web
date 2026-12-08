import { Injectable } from '@angular/core';
import { VaultRepository } from '../../../domain/repositories/vault.repository';
import { ApiResponse } from '../../../../../core/interfaces/api-response.interface';
import { VaultModel } from '../../../domain/models/vault.model';

@Injectable({
  providedIn: 'root',
})
export class UnarchiveVaultUseCase {
  constructor(private readonly repository: VaultRepository) {}

  execute(id: number): Promise<ApiResponse<VaultModel>> {
    return this.repository.unarchive(id);
  }
}
