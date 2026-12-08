import { Injectable } from '@angular/core';
import { VaultRepository } from '../../../domain/repositories/vault.repository';

@Injectable({
  providedIn: 'root',
})
export class RestoretVaultUseCase {
  constructor(private readonly repository: VaultRepository) {}

  execute(id: number): Promise<void> {
    return this.repository.restore(id);
  }
}
