import { describe, it, expect } from 'vitest'
import { MAX_BUCKET_NAME_LENGTH } from './buckets'
import type { BucketErrorCode } from './buckets'
import { bucketErrorMessage } from './bucketMessages'

const allCodes: BucketErrorCode[] = [
  'NAME_EMPTY',
  'NAME_TOO_LONG',
  'NAME_TAKEN',
  'RESTORE_NAME_TAKEN',
  'NOT_FOUND',
  'NOT_ACTIVE',
  'ALREADY_ARCHIVED',
  'NOT_ARCHIVED',
  'LAST_ACTIVE_BUCKET',
  'HAS_SHARE',
]

describe('bucketErrorMessage', () => {
  it('gives every code a non-empty message', () => {
    for (const code of allCodes) {
      expect(bucketErrorMessage({ code }).trim()).not.toBe('')
    }
  })

  it('states the length limit for a too-long name', () => {
    expect(bucketErrorMessage({ code: 'NAME_TOO_LONG' })).toContain(
      String(MAX_BUCKET_NAME_LENGTH),
    )
  })

  it('names the bucket and points to the split screen when it still has a share', () => {
    const message = bucketErrorMessage({ code: 'HAS_SHARE' }, { bucketName: 'Savings' })
    expect(message).toContain('Savings')
    expect(message).toMatch(/split/i)
  })

  it('still reads well when the bucket name is not given', () => {
    expect(bucketErrorMessage({ code: 'HAS_SHARE' })).toMatch(/split/i)
  })

  it('tells the user to rename one of the two when a restore clashes', () => {
    expect(bucketErrorMessage({ code: 'RESTORE_NAME_TAKEN' })).toMatch(/rename/i)
  })
})