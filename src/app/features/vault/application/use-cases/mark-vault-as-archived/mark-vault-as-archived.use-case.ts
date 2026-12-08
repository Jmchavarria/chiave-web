import { Injectable } from '@angular/core';
import { VaultRepository } from '../../../domain/repositories/vault.repository';
import { VaultModel } from '../../../domain/models/vault.model';
import { ApiResponse } from '../../../../../core/interfaces/api-response.interface';

@Injectable({
  providedIn: 'root',
})
export class MarkVaultAsArchivedUseCase {
  constructor(private readonly repository: VaultRepository) {}

  execute(id: number): Promise<ApiResponse<VaultModel>> {
    return this.repository.setArchived(id);
  }
}
