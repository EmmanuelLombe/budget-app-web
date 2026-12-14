import type { ExpenseError } from './expenses'

/** Extra detail some messages need. Pass the name of the bucket the expense was meant for. */
export interface ExpenseMessageContext {
  bucketName?: string
}

/** The text shown to the user for an expense error.
 *  No default case on purpose: if a new code is added to ExpenseErrorCode
 *  and not handled here, tsc fails until it is. */
export function expenseErrorMessage(
  error: ExpenseError,
  context: ExpenseMessageContext = {},
): string {
  const bucket = context.bucketName ?? 'This bucket'
  switch (error.code) {
    case 'BAD_AMOUNT':
      return 'Enter an amount greater than zero.'
    case 'BAD_DATE':
      return 'Enter a valid date.'
    case 'CATEGORY_NOT_FOUND':
      return 'Pick a category for this expense.'
    case 'NOT_FOUND':
      return 'That expense no longer exists.'
    case 'ALREADY_EXISTS':
      return 'That expense is already back.'
    case 'BUCKET_ARCHIVED':
      return `${bucket} is archived and can't take new expenses. Choose another category, or log this as unallocated.`
    case 'NO_SHARE_OR_BALANCE':
      return `${bucket} has no share of your split and no money left. Give it a share on the split screen first, or log this as unallocated.`
  }
}