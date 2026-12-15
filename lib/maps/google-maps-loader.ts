// A disabled map must never invoke the Google script loader, even without a key.
export const demoMapState: { isLoaded: boolean; loadError?: Error } = {
  isLoaded: false,
  loadError: new Error("External maps are disabled in this demo."),
};
