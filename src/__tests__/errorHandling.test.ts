import { describe, expect, it } from 'vitest';
import {
  decodeStratFromHash,
  validateDemHeader,
  validateStratDocument,
} from '../utils/demoLoader';

describe('Error handling & malformed file guards', () => {
  it('rejects legacy CS:GO HL2DEMO files explicitly', () => {
    const bytes = new Uint8Array(32);
    const text = 'HL2DEMO\0';
    for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
    expect(() => validateDemHeader(bytes)).toThrow(/CS:GO/);
  });

  it('rejects empty, truncated, or random corrupt demo headers explicitly', () => {
    expect(() => validateDemHeader(new Uint8Array(4))).toThrow();
    const corrupt = new TextEncoder().encode('NOT_A_CS2_DEMO_FILE_HEADER');
    expect(() => validateDemHeader(corrupt)).toThrow(/无效的 Demo 文件头/);

    const valid = new TextEncoder().encode('PBDEMS2\0\x00\x00\x00\x00\x00\x00\x00\x00');
    expect(() => validateDemHeader(valid)).not.toThrow();
  });

  it('rejects invalid strat JSON schemas cleanly and ignores garbage URL hashes safely', () => {
    expect(() => validateStratDocument(null)).toThrow(/无效/);
    expect(() => validateStratDocument({ version: 99, actors: [] })).toThrow(/无效/);
    expect(decodeStratFromHash('#s=%%%corrupt-not-lz%%%')).toBeNull();
  });
});
