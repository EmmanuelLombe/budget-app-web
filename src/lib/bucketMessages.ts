import { MAX_BUCKET_NAME_LENGTH } from './buckets'
import type { BucketError } from './buckets'

/** Extra detail some messages need. Pass the name of the bucket the user acted on. */
export interface BucketMessageContext {
  bucketName?: string
}

/** The text shown to the user for a bucket error.
 *  No default case on purpose: if a new code is added to BucketErrorCode
 *  and not handled here, tsc fails until it is. */
export function bucketErrorMessage(
  error: BucketError,
  context: BucketMessageContext = {},
): string {
  switch (error.code) {
    case 'NAME_EMPTY':
      return 'Give the bucket a name.'
    case 'NAME_TOO_LONG':
      return `Keep the name to ${MAX_BUCKET_NAME_LENGTH} characters or fewer.`
    case 'NAME_TAKEN':
      return 'You already have an active bucket with that name.'
    case 'RESTORE_NAME_TAKEN':
      return 'You already have an active bucket with that name. Rename one of them first.'
    case 'NOT_FOUND':
      return 'That bucket no longer exists.'
    case 'NOT_ACTIVE':
      return 'That bucket is not active.'
    case 'ALREADY_ARCHIVED':
      return 'That bucket is already archived.'
    case 'NOT_ARCHIVED':
      return 'That bucket is not archived.'
    case 'LAST_ACTIVE_BUCKET':
      return 'You need at least one active bucket.'
    case 'HAS_SHARE':
      return `${context.bucketName ?? 'This bucket'} still has a share of today's split. Move its share to another bucket on the split screen first.`
  }
}