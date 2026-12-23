import test from 'node:test';
import assert from 'node:assert/strict';
import { healthCheck, paydownPlan } from './rules.js';
const card = { id: 1, type: 'card', name: 'Visa', credit_limit: 100000, balance: 80000, overdue: 0 };
test('new borrower gets starter steps', () => assert.equal(healthCheck([]).hasHistory, false));
test('usage is calculated', () => assert.equal(healthCheck([card]).usage, 80));
test('paydown stops at available money', () => assert.equal(paydownPlan([card], 15000).plan[0].amount, 15000));
