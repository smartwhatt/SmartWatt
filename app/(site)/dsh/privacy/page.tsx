import type { Metadata } from 'next'
import styles from '../page.module.css'

export const metadata: Metadata = {
  title: 'Privacy policy — DSH Google Workspace',
  description:
    'How the DSH Google Workspace connector handles Google user data: what it accesses, where it is stored, and how it is removed.',
  alternates: { canonical: '/dsh/privacy' },
}

export default function DshPrivacyPage() {
  return (
    <main className={styles.page}>
      <nav className={styles.nav}>
        <a href="/dsh">← DSH Google Workspace</a>
        <a href="/">Home</a>
      </nav>

      <p className={styles.kicker}>Privacy policy</p>
      <h1 className={styles.title}>DSH Google Workspace</h1>
      <p className={styles.lede}>
        This policy explains what Google user data the connector accesses, why, where it goes, and how to remove
        it. Last updated 19 November 2026.
      </p>

      <section className={styles.section}>
        <h2 className={styles.h2}>1. Who operates this app</h2>
        <div className={styles.body}>
          <p>
            DSH Google Workspace is a private integration operated by Smart Wattanapornmongkol, an individual in
            Bangkok, Thailand. It runs on the operator’s own computer and connects only to the operator’s own
            Google Account. It is not offered to other users and has no sign-up.
          </p>
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.h2}>2. What Google user data is accessed</h2>
        <div className={styles.body}>
          <p>After the operator grants consent, the app can access:</p>
          <ul>
            <li>File metadata and contents in the operator’s Google Drive.</li>
            <li>Google Docs documents, to read and edit their text.</li>
            <li>Google Sheets spreadsheets, to read and write cell values.</li>
            <li>Google Slides presentations, to read and create slides.</li>
          </ul>
          <p>
            The app does not access Gmail, Calendar, Contacts, Photos, or any Google service outside the four
            listed above. It does not request Google account passwords; sign-in happens on Google’s own consent
            page.
          </p>
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.h2}>3. Why it is accessed</h2>
        <div className={styles.body}>
          <p>
            Solely to carry out the operator’s own requests to an AI assistant running locally — for example,
            “summarise this document”, “add a section to that doc”, or “make a spreadsheet of these figures”. Data
            is never used for advertising, profiling, credit assessment, or any purpose other than answering the
            request that caused the access.
          </p>
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.h2}>4. Where data is stored</h2>
        <div className={styles.body}>
          <p>
            Document contents are processed in memory on the operator’s computer and are not stored on any server
            run by this app. The app stores one item on disk: an OAuth refresh token, in a file readable only by
            the operator’s user account on that computer. That token lets the app act on the operator’s Drive
            without asking for consent on every request.
          </p>
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.h2}>5. Sharing and transfer</h2>
        <div className={styles.body}>
          <p>
            Google user data is not sold, rented, or shared with any third party. It is not transferred to anyone
            else, and it is not used to develop, improve, or train generalised or non-personalised AI models. The
            only parties involved in a request are Google (whose APIs are called) and the model provider the
            operator has configured for their own assistant, which receives only the text the operator’s request
            needs.
          </p>
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.h2}>6. Limited Use disclosure</h2>
        <div className={styles.body}>
          <p>
            This app’s use and transfer of information received from Google APIs adheres to the{' '}
            <a className={styles.inline} href="https://developers.google.com/terms/api-services-user-data-policy">
              Google API Services User Data Policy
            </a>
            , including the Limited Use requirements.
          </p>
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.h2}>7. Retention and deletion</h2>
        <div className={styles.body}>
          <p>
            No copy of Google user data is retained after a request completes. The stored token can be removed at
            any time by deleting the local credential file or by revoking access at{' '}
            <a className={styles.inline} href="https://myaccount.google.com/permissions">
              myaccount.google.com/permissions
            </a>
            , which stops all further access immediately.
          </p>
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.h2}>8. Contact</h2>
        <div className={styles.body}>
          <p>
            Questions about this policy or a data request:{' '}
            <a className={styles.inline} href="mailto:smartwattana@gmail.com">
              smartwattana@gmail.com
            </a>
            .
          </p>
        </div>
      </section>

      <div className={styles.meta}>
        <span>Operated by Smart Wattanapornmongkol, Bangkok, Thailand.</span>
        <span>Last updated 19 November 2026.</span>
      </div>
    </main>
  )
}
