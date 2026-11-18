import type { Metadata } from 'next'
import styles from './page.module.css'

export const metadata: Metadata = {
  title: 'DSH Google Workspace — Smart Wattanapornmongkol',
  description:
    'A personal connector that lets a DeepSeek Harness agent read, search and edit files in the owner’s own Google Drive, Docs, Sheets and Slides.',
  alternates: { canonical: '/dsh' },
}

export default function DshPage() {
  return (
    <main className={styles.page}>
      <nav className={styles.nav}>
        <a href="/">← Smart Wattanapornmongkol</a>
        <a href="/dsh/privacy">Privacy policy</a>
      </nav>

      <p className={styles.kicker}>Personal integration</p>
      <h1 className={styles.title}>DSH Google Workspace</h1>
      <p className={styles.lede}>
        A personal connector for DeepSeek Harness. It lets an AI assistant that runs on my own computer read,
        search, create and edit documents in my own Google Drive account.
      </p>

      <section className={styles.section}>
        <h2 className={styles.h2}>What it does</h2>
        <div className={styles.body}>
          <p>
            The connector is a small program installed on my machine. When I ask the assistant to work with a
            document, it calls Google’s Drive, Docs, Sheets and Slides APIs with my permission. It can:
          </p>
          <ul>
            <li>Search and read files in my Drive.</li>
            <li>Create Google Docs, Sheets and Slides, and append or edit their contents.</li>
            <li>Upload, download, move, share and trash files in my Drive.</li>
          </ul>
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.h2}>Who uses it</h2>
        <div className={styles.body}>
          <p>
            This is a single-user, private tool. It is not published, distributed or offered as a service to
            anyone else, and no third party can sign in to it. It exists so that one person — the owner of the
            Google account it connects to — can use an AI assistant with their own documents.
          </p>
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.h2}>How data is handled</h2>
        <div className={styles.body}>
          <p>
            File contents are read on demand and returned to the assistant running locally. They are not stored on
            any server operated by this app, and they are not shared with, sold to, or used to train any third
            party. The only credential kept is an OAuth refresh token, stored locally on the owner’s computer.
          </p>
          <p>
            Access can be revoked at any time by removing the app from{' '}
            <a className={styles.inline} href="https://myaccount.google.com/permissions">
              the Google account’s connected apps
            </a>
            . Full details are in the{' '}
            <a className={styles.inline} href="/dsh/privacy">
              privacy policy
            </a>
            .
          </p>
        </div>
      </section>

      <div className={styles.meta}>
        <span>Operated by Smart Wattanapornmongkol, Bangkok, Thailand.</span>
        <span>
          Contact:{' '}
          <a className={styles.inline} href="mailto:smartwattana@gmail.com">
            smartwattana@gmail.com
          </a>
        </span>
        <span>Last updated 19 November 2026.</span>
      </div>
    </main>
  )
}
