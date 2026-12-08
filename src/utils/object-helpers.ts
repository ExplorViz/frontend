export default function isObject(obj: any): obj is object {
  return Object.prototype.toString.call(obj) === '[object Object]';
}

export function isStringRecord(x: any): x is Record<string, any> {
  return typeof x === 'object' && x !== null && !Array.isArray(x) && Object.getOwnPropertySymbols(x).length === 0;
}
