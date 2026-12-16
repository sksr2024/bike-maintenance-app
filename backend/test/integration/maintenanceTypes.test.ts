import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';

describe('GET /maintenance-types', () => {
  it('returns the fixed list of maintenance types in definition order without requiring authentication', async () => {
    const app = createApp();

    const response = await request(app).get('/maintenance-types');

    expect(response.status).toBe(200);
    expect(response.body).toEqual([
      'オイル交換',
      'チェーン清掃・注油',
      'タイヤ交換',
      'ブレーキパッド交換',
      'バッテリー交換',
      '冷却水交換',
      'スパークプラグ交換',
      'エアフィルター交換',
    ]);
  });
});
