import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditBlock } from '../entities/audit_block.entity';
import * as crypto from 'crypto';

export interface AuditFieldChange {
  field: string;
  label: string;
  before: unknown;
  after: unknown;
}

export function buildFieldDiffs(
  before: Record<string, any> | null | undefined,
  after: Record<string, any> | null | undefined,
  labels: Record<string, string> = {},
): AuditFieldChange[] {
  const b = before || {};
  const a = after || {};
  const keys = Array.from(new Set([...Object.keys(b), ...Object.keys(a)]));
  const changes: AuditFieldChange[] = [];
  for (const k of keys) {
    const prev = b[k] === undefined || b[k] === null ? '' : b[k];
    const next = a[k] === undefined || a[k] === null ? '' : a[k];
    const prevNorm = typeof prev === 'object' ? JSON.stringify(prev) : String(prev);
    const nextNorm = typeof next === 'object' ? JSON.stringify(next) : String(next);
    if (prevNorm !== nextNorm) {
      changes.push({
        field: k,
        label: labels[k] || k,
        before: prev,
        after: next,
      });
    }
  }
  return changes;
}

export function formatDiffSummary(
  changes: AuditFieldChange[],
  fallback: string,
): string {
  if (!changes || changes.length === 0) return fallback;
  const parts = changes.slice(0, 4).map((c) => {
    const bStr = String(c.before ?? '').trim() || 'empty';
    const aStr = String(c.after ?? '').trim() || 'empty';
    const shortB = bStr.length > 28 ? `${bStr.slice(0, 25)}...` : bStr;
    const shortA = aStr.length > 28 ? `${aStr.slice(0, 25)}...` : aStr;
    return `${c.label}: ${shortB} → ${shortA}`;
  });
  const suffix = changes.length > 4 ? ` (+${changes.length - 4} more)` : '';
  return `${parts.join(' · ')}${suffix}`;
}

@Injectable()
export class BlockchainService {
  private readonly logger = new Logger(BlockchainService.name);
  private writeQueue: Promise<unknown> = Promise.resolve();

  constructor(
    @InjectRepository(AuditBlock)
    private readonly auditRepo: Repository<AuditBlock>,
  ) {}

  /// Calculate SHA-256 hash for a given block's contents
  calculateHash(
    index: number,
    previousHash: string,
    timestamp: string,
    actionType: string,
    dataPayload: string,
    nonce: number,
  ): string {
    const raw = `${index}${previousHash}${timestamp}${actionType}${dataPayload}${nonce}`;
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  /// Appends a new immutable block to the tamper-proof ledger (serialized & fail-safe)
  async recordBlock(actionType: string, payload: Record<string, any>): Promise<AuditBlock> {
    const run = async (): Promise<AuditBlock> => {
      try {
        const lastBlock = await this.auditRepo.findOne({
          order: { blockIndex: 'DESC' },
        });

        const index = lastBlock ? lastBlock.blockIndex + 1 : 0;
        const previousHash = lastBlock
          ? lastBlock.hash
          : '0000000000000000000000000000000000000000000000000000000000000000';
        const timestampStr = new Date().toISOString();
        const payloadStr = JSON.stringify(payload ?? {});
        const nonce = 0;

        const hash = this.calculateHash(
          index,
          previousHash,
          timestampStr,
          actionType,
          payloadStr,
          nonce,
        );

        const block = this.auditRepo.create({
          blockIndex: index,
          actionType: String(actionType || 'EVENT').slice(0, 50),
          dataPayload: payloadStr,
          previousHash,
          hash,
          nonce,
        });

        return await this.auditRepo.save(block);
      } catch (err: any) {
        this.logger.warn(
          `Audit block write skipped for ${actionType}: ${err?.message || err}`,
        );
        return this.auditRepo.create({
          blockIndex: -1,
          actionType: String(actionType || 'EVENT').slice(0, 50),
          dataPayload: JSON.stringify(payload ?? {}),
          previousHash: '',
          hash: '',
          nonce: 0,
        });
      }
    };

    const next = this.writeQueue.then(run, run);
    this.writeQueue = next.then(
      () => undefined,
      () => undefined,
    );
    return next as Promise<AuditBlock>;
  }

  /// Verifies the full chain integrity from Genesis block to latest block
  async verifyChainIntegrity(): Promise<{
    isValid: boolean;
    totalBlocks: number;
    brokenAtBlockIndex?: number;
  }> {
    const blocks = await this.auditRepo.find({
      order: { blockIndex: 'ASC' },
    });

    for (let i = 0; i < blocks.length; i++) {
      const current = blocks[i];

      // Check current block's hash validity
      const recalculated = this.calculateHash(
        current.blockIndex,
        current.previousHash,
        current.timestamp instanceof Date ? current.timestamp.toISOString() : new Date(current.timestamp).toISOString(),
        current.actionType,
        current.dataPayload,
        current.nonce,
      );

      if (current.hash !== recalculated) {
        return {
          isValid: false,
          totalBlocks: blocks.length,
          brokenAtBlockIndex: current.blockIndex,
        };
      }

      // Check pointer link to previous block
      if (i > 0) {
        const previous = blocks[i - 1];
        if (current.previousHash !== previous.hash) {
          return {
            isValid: false,
            totalBlocks: blocks.length,
            brokenAtBlockIndex: current.blockIndex,
          };
        }
      }
    }

    return { isValid: true, totalBlocks: blocks.length };
  }

  /// Fetch all recorded blocks for developer/admin inspection
  async getAllBlocks(): Promise<AuditBlock[]> {
    return await this.auditRepo.find({
      order: { blockIndex: 'DESC' },
    });
  }
}
