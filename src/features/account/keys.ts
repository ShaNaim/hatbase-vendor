/** Query keys for the shopper's own data. All start with `account`, so signing out can drop them in one go. */
export const ME_KEY = ['account', 'me'] as const
export const ADDRESSES_KEY = ['account', 'addresses'] as const
