import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCronExpression } from '../src/utils/cron';

test('accepts valid 5-field cron expressions and aliases', () => {
    assert.equal(validateCronExpression('*/5 * * * *'), null);
    assert.equal(validateCronExpression('0 * * * *'), null);
    assert.equal(validateCronExpression('15,45 8-18 * * 1-5'), null);
    assert.equal(validateCronExpression('@hourly'), null);
});

test('rejects invalid cron expressions', () => {
    assert.ok(validateCronExpression(''));
    assert.ok(validateCronExpression('* * *'));
    assert.ok(validateCronExpression('60 * * * *'));
    assert.ok(validateCronExpression('*/0 * * * *'));
    assert.ok(validateCronExpression('10-5 * * * *'));
    assert.ok(validateCronExpression('not a cron'));
});
