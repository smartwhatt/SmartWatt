import type { Access, FieldAccess } from 'payload'

/** Anyone may read published portfolio content. */
export const anyone: Access = () => true

/** Only signed-in editors may change content. */
export const authenticated: Access = ({ req: { user } }) => Boolean(user)

export const authenticatedField: FieldAccess = ({ req: { user } }) => Boolean(user)

/**
 * Only a deploy-trusted account may upload a bundle or change one.
 *
 * A bundle runs its own JavaScript next to `/admin`, so this permission is
 * larger than the permission to edit content. The list lives in the environment
 * (`BUNDLE_EDITOR_EMAILS`), not in the CMS, so a content editor cannot grant it
 * to another account. With no list, the first account of the database is the
 * owner.
 */
export const bundleAuthor: Access = ({ req: { user } }) => {
  const email = typeof user?.email === 'string' ? user.email.toLowerCase() : ''
  if (!email) return false

  const listed = (process.env.BUNDLE_EDITOR_EMAILS ?? '')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean)
  if (listed.length) return listed.includes(email)
  return user?.id === 1
}

/**
 * A signed-in editor reads every record. Other readers get published records only.
 * Use this rule for a collection that has a `status` field.
 */
export const publishedOrSignedIn: Access = ({ req: { user } }) =>
  user ? true : { status: { equals: 'published' } }
