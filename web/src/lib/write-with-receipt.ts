import { request } from './http';

export function writeWithReceipt<Payload, Result, Receipt = Result | null>(
  path: string, method: 'POST' | 'PATCH' | 'PUT', receiptPath = path + '/result',
) {
  return {
    write: (json: Payload, headers: HeadersInit) => request<Result>(path, { method, json, headers }),
    receipt: (json: Payload, headers: HeadersInit) =>
      request<Receipt>(receiptPath, { method: 'POST', readOnly: true, json, headers }),
  };
}
