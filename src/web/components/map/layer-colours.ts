/** The colour of each map layer in data/. A layer without a colour here cannot be shown. */
export const layerColours: Readonly<Record<string, string>> = {
  field: '#257358',
  pipeline: '#6c509f',
  processing: '#137f99',
  terminal: '#a16a28',
  refinery: '#b24f4d',
};

export const isLayer = (id: string): boolean => Object.hasOwn(layerColours, id);
