const assert = require('node:assert/strict')
const path = require('node:path')
const { test } = require('node:test')
const { loadTs } = require('./loadTs.cjs')

class ApiError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

const { accountFailure, fieldErrorFor, generalErrorFor } = loadTs(
  path.resolve(__dirname, '../src/pages/SettingsPage/desktop/accountErrors.ts'),
  {
    '@carrot/shared/api/errors': { ApiError, getRateLimitMessage: () => null },
  }
)

const t = (key) => key

test('a server code with a known field is routed to that field', () => {
  const failure = accountFailure(new ApiError('CURRENT_PASSWORD_INVALID'), t)

  assert.equal(failure.field, 'currentPassword')
  assert.equal(fieldErrorFor(failure, 'currentPassword'), failure.message)
  assert.equal(fieldErrorFor(failure, 'code'), null)
})

test('an unknown failure has no field and shows in the form-level alert', () => {
  const failure = accountFailure(new Error('boom'), t)

  assert.equal(failure.field, null)
  assert.equal(generalErrorFor(failure, ['currentPassword']), failure.message)
})

test('a field error is never repeated in the form-level alert', () => {
  const failure = accountFailure(new ApiError('ACCOUNT_CODE_INVALID'), t)

  assert.equal(generalErrorFor(failure, ['code']), null)
})

test('a field error whose field is not on screen falls back to the alert', () => {
  const failure = accountFailure(new ApiError('EMAIL_UNAVAILABLE'), t)

  assert.equal(generalErrorFor(failure, ['code']), failure.message)
  assert.equal(generalErrorFor(null, ['code']), null)
})

test('a 422 is an email error', () => {
  assert.equal(accountFailure(new ApiError('x', 422), t).field, 'email')
})
