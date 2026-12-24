// These modules have no file. scripts/lib/bundle.ts generates them when it builds the worker.
declare module 'virtual:site-data' {
  const data: import('../shared/types.ts').SiteData;
  export default data;
}
declare module 'virtual:client' {
  const client: import('../shared/rendering.ts').ClientFiles;
  export default client;
}
declare module 'virtual:today' {
  /** The day that the dev server was told to use. The published worker has none. */
  const today: string | undefined;
  export default today;
}
declare module 'virtual:version' {
  const version: string;
  export default version;
}
declare module 'virtual:static-files' {
  const files: import('./static-files.ts').StaticFiles;
  export default files;
}
