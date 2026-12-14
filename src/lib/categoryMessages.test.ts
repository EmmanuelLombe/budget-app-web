import { describe, it, expect } from 'vitest'
import { MAX_CATEGORY_NAME_LENGTH } from './categoryRules'
import type { CategoryErrorCode } from './categoryRules'
import { categoryErrorMessage } from './categoryMessages'

const allCodes: CategoryErrorCode[] = [
  'NAME_EMPTY',
  'NAME_TOO_LONG',
  'NAME_TAKEN',
  'NOT_FOUND',
  'BUCKET_NOT_FOUND',
  'BUCKET_ARCHIVED',
  'IN_USE',
  'TARGET_NOT_FOUND',
  'SAME_CATEGORY',
  'LAST_CATEGORY',
]

describe('categoryErrorMessage', () => {
  it('gives every code a non-empty message', () => {
    for (const code of allCodes) {
      expect(categoryErrorMessage({ code }).trim()).not.toBe('')
    }
  })

  it('states the length limit for a too-long name', () => {
    expect(categoryErrorMessage({ code: 'NAME_TOO_LONG' })).toContain(
      String(MAX_CATEGORY_NAME_LENGTH),
    )
  })
})