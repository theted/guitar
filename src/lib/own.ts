/** Whether `key` names an entry of the catalog */
export const hasOwn = <T extends object>(catalog: T, key: unknown): key is keyof T =>
  typeof key === "string" && Object.prototype.hasOwnProperty.call(catalog, key);
