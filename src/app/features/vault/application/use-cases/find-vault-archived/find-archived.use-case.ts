import { Injectable } from '@angular/core';
import { VaultRepository } from '../../../domain/repositories/vault.repository';
import { VaultModel } from '../../../domain/models/vault.model';
import {
  ApiResponse,
  PaginatedApiResponse,
} from '../../../../../core/interfaces/api-response.interface';

@Injectable({
  providedIn: 'root',
})
export class FindVaultArchivedUseCase {
  constructor(private readonly vaultRepository: VaultRepository) {}

  async execute(): Promise<PaginatedApiResponse<VaultModel>> {
    return await this.vaultRepository.findArchived();
  }
}
