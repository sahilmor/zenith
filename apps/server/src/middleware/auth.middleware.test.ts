import type { Request } from 'express';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { TokenService } from '../features/auth/services/token.service.js';
import { UserModel } from '../features/users/models/user.model.js';

let mongo: MongoMemoryServer;
beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

it('looks the account up once a minute, notices when it is gone, and answers 304 when unchanged', async () => {
  const user = await UserModel.create({
    name: 'Ada',
    email: 'ada@example.test',
    password: 'Secure-password-1',
  });
  const token = new TokenService().generateAccessToken({
    userId: user.id,
    email: user.email,
    role: 'user',
  });
  const app = createApp();
  const list = (headers: Partial<Request['headers']> = {}) =>
    request(app)
      .get('/api/notifications/unread-count')
      .set({ Authorization: `Bearer ${token}`, ...headers });
  const lookups = vi.spyOn(UserModel, 'findById');

  const first = await list().expect(200);
  // The browser sends back the tag it was given. Nothing changed, so nothing is sent again.
  const again = await list({ 'If-None-Match': first.headers['etag'] }).expect(304);
  expect(again.text).toBe('');
  expect(lookups).toHaveBeenCalledTimes(1);
  expect(first.headers['cache-control']).toBe('private, no-cache');

  await UserModel.deleteOne({ _id: user._id });
  const now = Date.now();
  vi.spyOn(Date, 'now').mockReturnValue(now + 61_000);
  await list().expect(401);
});
