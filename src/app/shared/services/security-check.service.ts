import { Injectable } from '@angular/core';
import { VaultModel } from '../../features/vault/domain/models/vault.model';

export type SecurityIssueType = 'weak-password' | 'reused-password' | 'stale-item';

export interface SecurityIssue {
  item: VaultModel;
  type: SecurityIssueType;
  label: string;
  detail: string;
}

export interface SecurityAuditReport {
  score: number;
  totalAnalyzed: number;
  weakCount: number;
  reusedCount: number;
  staleCount: number;
  issues: SecurityIssue[];
}

@Injectable({ providedIn: 'root' })
export class SecurityCheckService {
  analyze(items: VaultModel[]): SecurityAuditReport {
    const issues: SecurityIssue[] = [];
    const passwordCounts = new Map<string, number>();

    const getSecret = (item: VaultModel): string | undefined => {
      const record = item as unknown as Record<string, unknown>;
      const candidate = record['password'] ?? record['secret'] ?? record['value'];
      return typeof candidate === 'string' && candidate.length > 0 ? candidate : undefined;
    };

    for (const item of items) {
      const secret = getSecret(item);
      if (secret) {
        passwordCounts.set(secret, (passwordCounts.get(secret) ?? 0) + 1);
      }
    }

    let weakCount = 0;
    let reusedCount = 0;
    let staleCount = 0;
    const staleThresholdMs = 180 * 24 * 60 * 60 * 1000; // 180 días
    const now = Date.now();

    for (const item of items) {
      const secret = getSecret(item);

      if (secret && secret.length < 12) {
        weakCount++;
        issues.push({
          item,
          type: 'weak-password',
          label: 'Weak password',
          detail: 'Shorter than 12 characters',
        });
      }

      if (secret && (passwordCounts.get(secret) ?? 0) > 1) {
        reusedCount++;
        issues.push({
          item,
          type: 'reused-password',
          label: 'Reused password',
          detail: 'Used across multiple vault items',
        });
      }

      const updatedTime = item.updatedAt ? new Date(item.updatedAt).getTime() : NaN;
      if (!Number.isNaN(updatedTime) && now - updatedTime > staleThresholdMs) {
        staleCount++;
        issues.push({
          item,
          type: 'stale-item',
          label: 'Needs review',
          detail: 'Not updated in over 6 months',
        });
      }
    }

    const totalAnalyzed = items.length;
    const penalty = weakCount * 15 + reusedCount * 20 + staleCount * 8;
    const score = totalAnalyzed === 0 ? 100 : Math.max(0, Math.min(100, 100 - penalty));

    return {
      score,
      totalAnalyzed,
      weakCount,
      reusedCount,
      staleCount,
      issues,
    };
  }
}