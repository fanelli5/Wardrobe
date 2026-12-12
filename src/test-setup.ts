import 'fake-indexeddb/auto';
import '@testing-library/react';

// jsdom Blobs are not Node Blobs, so Node's URL.createObjectURL rejects them.
let urlN = 0;
URL.createObjectURL = () => `blob:test/${++urlN}`;
URL.revokeObjectURL = () => {};
