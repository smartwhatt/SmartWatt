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
 * larger than the permission to edit content. Use immutable account IDs from
 * the deployment, not email addresses that an editor can change.
 */
export function isBundleAuthor(user: { id: number | string } | null | undefined) {
  return Boolean(user && process.env.BUNDLE_EDITOR_IDS?.split(',').some((id) => id.trim() === String(user.id)))
}

export const bundleAuthor: Access = ({ req: { user } }) => isBundleAuthor(user)

/**
 * A signed-in editor reads every record. Other readers get published records only.
 * Use this rule for a collection that has a `status` field.
 */
export const publishedOrSignedIn: Access = ({ req: { user } }) =>
  user ? true : { status: { equals: 'published' } }
