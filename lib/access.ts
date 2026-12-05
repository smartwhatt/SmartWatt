import type { Access, FieldAccess } from 'payload'

/** Anyone may read published portfolio content. */
export const anyone: Access = () => true

/** Only signed-in editors may change content. */
export const authenticated: Access = ({ req: { user } }) => Boolean(user)

export const authenticatedField: FieldAccess = ({ req: { user } }) => Boolean(user)

/**
 * A signed-in editor reads every record. Other readers get published records only.
 * Use this rule for a collection that has a `status` field.
 */
export const publishedOrSignedIn: Access = ({ req: { user } }) =>
  user ? true : { status: { equals: 'published' } }
