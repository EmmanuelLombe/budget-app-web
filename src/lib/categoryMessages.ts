import { MAX_CATEGORY_NAME_LENGTH } from './categoryRules'
import type { CategoryError } from './categoryRules'

/** The text shown to the user for a category error.
 *  No default case on purpose: if a new code is added to CategoryErrorCode
 *  and not handled here, tsc fails until it is. */
export function categoryErrorMessage(error: CategoryError): string {
  switch (error.code) {
    case 'NAME_EMPTY':
      return 'Give the category a name.'
    case 'NAME_TOO_LONG':
      return `Keep the name to ${MAX_CATEGORY_NAME_LENGTH} characters or fewer.`
    case 'NAME_TAKEN':
      return 'You already have a category with that name.'
    case 'NOT_FOUND':
      return 'That category no longer exists.'
    case 'BUCKET_NOT_FOUND':
      return 'That bucket no longer exists.'
    case 'BUCKET_ARCHIVED':
      return 'That bucket is archived. Choose an active bucket.'
    case 'IN_USE':
      return 'Some expenses use this category. Choose where to move them first.'
    case 'TARGET_NOT_FOUND':
      return 'The category to move the expenses to no longer exists.'
    case 'SAME_CATEGORY':
      return 'Choose a different category to move the expenses to.'
    case 'LAST_CATEGORY':
      return 'You need at least one category.'
  }
}