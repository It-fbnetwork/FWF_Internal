import type { Classification } from "./report-classification";

export type DailyReport = {
  date: string;
  kind: string;
  name: string;
  file: File;
  uploadedAt?: number;
  classification?: Classification;
};

export function openReportDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("fwf-daily-reports", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("reports", { keyPath: ["date", "kind", "name"] });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function readReports(db: IDBDatabase): Promise<DailyReport[]> {
  return new Promise((resolve, reject) => {
    const request = db.transaction("reports").objectStore("reports").getAll();
    request.onsuccess = () => resolve(request.result.reverse());
    request.onerror = () => reject(request.error);
  });
}

export function saveReports(db: IDBDatabase, reports: DailyReport[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("reports", "readwrite");
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
    const store = transaction.objectStore("reports");
    for (const report of reports) store.put(report);
  });
}
