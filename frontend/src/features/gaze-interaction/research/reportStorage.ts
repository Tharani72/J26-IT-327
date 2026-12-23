import type { ResearchSession } from './results'

export interface ReportStorage {
  load(): Promise<ResearchSession[]>
  put(row: ResearchSession): Promise<void>
  remove(id: string): Promise<void>
  clear(): Promise<void>
}
/** Local summary storage only. No models, collectors, images or camera access. */
export class IndexedReportStorage implements ReportStorage {
  constructor(private factory: IDBFactory = indexedDB, private name = 'omnisign-research-summaries') {}
  private connection: Promise<IDBDatabase> | null = null
  private open() {
    if (this.connection) return this.connection
    let blocked = false
    const opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = this.factory.open(this.name, 1)
      request.onupgradeneeded = () => request.result.createObjectStore('sessions', { keyPath: 'sessionId' })
      request.onerror = () => reject(request.error ?? new Error('indexeddb-open-failed'))
      request.onblocked = () => { blocked = true; reject(new Error('indexeddb-upgrade-blocked')) }
      request.onsuccess = () => { const db = request.result; if (blocked) { db.close(); return } db.onversionchange = () => { db.close(); this.connection = null }; db.onclose = () => { this.connection = null }; resolve(db) }
    })
    this.connection = opening
    void opening.catch(() => { if (this.connection === opening) this.connection = null })
    return opening
  }
  private async transaction<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) {
    const db = await this.open()
    return await new Promise<T>((resolve, reject) => {
        const transaction = db.transaction('sessions', mode), request = work(transaction.objectStore('sessions'))
        transaction.oncomplete = () => resolve(request.result)
        transaction.onabort = () => reject(transaction.error ?? new Error('indexeddb-transaction-aborted'))
        transaction.onerror = () => reject(transaction.error ?? request.error ?? new Error('indexeddb-write-failed'))
      })
  }
  load() { return this.transaction('readonly', store => store.getAll()) as Promise<ResearchSession[]> }
  async put(row: ResearchSession) { await this.transaction('readwrite', store => store.put(row)) }
  async remove(id: string) { await this.transaction('readwrite', store => store.delete(id)) }
  async clear() { await this.transaction('readwrite', store => store.clear()) }
}
