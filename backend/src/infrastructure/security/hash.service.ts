import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import { roundKg } from '../../core/domain/utils/quantity.util';

@Injectable()
export class HashService {
  /**
   * Generates a SHA-256 hash for a given payload and previous hash.
   */
  generateHash(payload: any, previousHash: string | null): string {
    // Ordena as chaves para garantir que o JSON.stringify seja determinístico
    const sortedPayload = this.sortKeys(payload);
    const dataString = JSON.stringify(sortedPayload);

    // Concatena com o hash anterior (ou 'GENESIS' se for o primeiro)
    const contentToHash = `${previousHash || 'GENESIS'}|${dataString}`;

    return crypto.createHash('sha256').update(contentToHash).digest('hex');
  }

  /**
   * Sorts object keys recursively to ensure deterministic JSON stringification.
   */
  private sortKeys(obj: unknown): unknown {
    if (obj === null || typeof obj !== 'object') {
      return obj;
    }

    if (Array.isArray(obj)) {
      return obj.map((item) => this.sortKeys(item));
    }

    // Guarda defensiva para Prisma.Decimal (possui método toNumber())
    if (
      'toNumber' in obj &&
      typeof (obj as { toNumber?: unknown }).toNumber === 'function'
    ) {
      return roundKg((obj as { toNumber: () => number }).toNumber());
    }

    const record = obj as Record<string, unknown>;
    return Object.keys(record)
      .sort()
      .reduce<Record<string, unknown>>((result, key) => {
        result[key] = this.sortKeys(record[key]);
        return result;
      }, {});
  }
}
