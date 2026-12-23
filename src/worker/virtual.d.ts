// These modules have no file. scripts/lib/bundle.ts generates them when it builds the worker.
declare module 'virtual:dataset' {
  const dataset: import('../shared/types.ts').Dataset;
  export default dataset;
}
declare module 'virtual:site-data' {
  const data: import('../shared/types.ts').SiteData;
  export default data;
}
declare module 'virtual:static-files' {
  const files: import('./static-files.ts').StaticFiles;
  export default files;
}
