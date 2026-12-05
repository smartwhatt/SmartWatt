import type { CollectionConfig } from 'payload'

import { anyone, authenticated, isBundleAuthor } from '../lib/access'

export const Users: CollectionConfig = {
  slug: 'users',
  admin: {
    useAsTitle: 'email',
    group: 'Settings',
  },
  auth: true,
  access: {
    read: anyone,
    create: authenticated,
    // An editor must not be able to reset another account's credentials.
    update: ({ req: { user } }) => (isBundleAuthor(user) ? true : user ? { id: { equals: user.id } } : false),
    delete: ({ req: { user } }) => isBundleAuthor(user),
  },
  fields: [
    {
      name: 'name',
      type: 'text',
    },
  ],
}
